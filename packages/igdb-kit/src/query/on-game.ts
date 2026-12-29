import { type EndpointName, entities } from "../generated/schema";
import { type ExecuteOptions, MAX_LIMIT, type Query, type QueryRunner, type QueryState } from "./query";

/** One piece of a `where`, after its spaces. A text that holds anything else is left to the games themselves. */
const TOKEN = /\s*("(?:[^"\\]|\\.)*"|[A-Za-z_][\w.]*|-?\d+|!=|[<>]=?|[=~&|*,()[\]{}])/y;
const LITERALS = new Set(["null", "true", "false"]);
/**
 * Longest filter, or list of fields, that rows carry for their games. Every page of rows repeats it:
 * past this, the games are read on their own, 500 ids at a time.
 */
const LONGEST = 2_000;

interface Token {
  text: string;
  /** Where it starts and ends in the filter. */
  start: number;
  end: number;
}

/**
 * @internal The filter of a games query as a row that points to a game says it: `rating >= 90` is
 * `game.rating >= 90` on `release_dates`. `undefined` for a filter that only the games answer: beyond
 * one more relation (`involved_companies.company.country`), IGDB finds fewer rows there, or none,
 * without an error.
 *
 * The rest of the text stays as it was, so that IGDB refuses what it would have refused. Two fields
 * are not said the same way: the game's `id` is the row's own `game`, since IGDB ignores a filter on
 * `game.id`, and `rating != 80`, which keeps the games without a rating on `games` but not through
 * `game.`, asks for them by name.
 */
export function onGame(where: string): string | undefined {
  const tokens = tokensOf(where);
  if (tokens === undefined) return undefined;
  let out = "";
  let written = 0;
  for (let i = 0; i < tokens.length; i++) {
    const { text, start, end } = tokens[i] as Token;
    if (!isWord(text) || LITERALS.has(text)) continue;
    const [field = "", inner, ...further] = text.split(".");
    // IGDB ignores a filter on the id of a relation, and refuses it one relation further.
    if (entities.Game?.[field] === undefined || inner === "id" || further.length > 0) return undefined;
    const name = text === "id" ? "game" : `game.${text}`;
    out += where.slice(written, start);
    written = end;
    const differs = tokens[i + 1]?.text === "!=" && tokens[i + 2]?.text !== "null";
    if (differs && inner === undefined && text !== "id") {
      const last = valueEnd(tokens, i + 2);
      if (last === undefined) return undefined;
      written = (tokens[last] as Token).end;
      const other = `${name}${where.slice(end, written)}`;
      // `rating != (80,null)` leaves out the games without a rating too.
      const rated = tokens.slice(i + 2, last).some((token) => token.text === "null");
      out += rated ? other : `(${name} = null | ${other})`;
      i = last;
    } else out += name;
  }
  return out + where.slice(written);
}

const isWord = (text: string) => /^[A-Za-z_]/.test(text);

function tokensOf(where: string): Token[] | undefined {
  const tokens: Token[] = [];
  const length = where.trimEnd().length;
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < length) {
    const text = TOKEN.exec(where)?.[1];
    if (text === undefined) return undefined;
    tokens.push({ text, start: TOKEN.lastIndex - text.length, end: TOKEN.lastIndex });
  }
  return tokens.length > 0 ? tokens : undefined;
}

/** The last piece of the value that starts at `start`: a list up to its bracket, a text with its stars. */
function valueEnd(tokens: readonly Token[], start: number): number | undefined {
  const at = (i: number) => tokens[i]?.text;
  const close = { "(": ")", "[": "]", "{": "}" }[at(start) ?? ""];
  if (close !== undefined) {
    for (let i = start; i < tokens.length; i++) if (at(i) === close) return i;
    return undefined;
  }
  const value = at(start) === "*" ? start + 1 : start;
  const text = at(value);
  if (text === undefined || (!/^["\d-]/.test(text) && !LITERALS.has(text))) return undefined;
  return at(value + 1) === "*" ? value + 1 : value;
}

/** @internal The filter of `games`, its names replaced by ids: rows of another table can say it too. */
export async function idsOfNames(
  games: Pick<Query<"games", unknown>, "state">,
  runner: QueryRunner,
  execute: ExecuteOptions,
): Promise<Pick<QueryState, "where" | "lookups">> {
  const { where, lookups } = games.state;
  if (where === undefined || !lookups?.length) return { where };
  const { namesToIds } = runner.part("lookups") ?? (await runner.load("lookups", execute.signal));
  return { where: await namesToIds(where, lookups, runner, execute), lookups: undefined };
}

/** @internal Rows that point to a game, for the games a query selects and filters. */
export interface RowsOfGames<T> {
  /** Each row with the id of its game: those of the games that pass the filter, when it can be said here. */
  rows: Query<EndpointName, T>;
  /** The same rows, each with its game as selected. `undefined` when the games are better read on their own. */
  withGames: Query<EndpointName, T> | undefined;
}

/**
 * @internal The query `rows`, whose rows point to a game by `game`, for the games that `games` selects
 * and filters. With their games, the rows take one request where the rows, then their games, take two.
 *
 * The games are better read on their own with an `exclude` (IGDB ignores it there), and with fields so
 * heavy that a game repeated on several rows would cost more than a request. A row whose game IGDB
 * deleted comes back without it.
 */
export function rowsOfGames<T>(
  rows: Query<EndpointName, T>,
  games: Pick<Query<"games", unknown>, "state" | "pageRows">,
): RowsOfGames<T> {
  const { fields, exclude, where, written, search, cacheTtlMs } = games.state;
  const mine = rows.with({ cacheTtlMs });
  // Beside a `search`, IGDB reads the same filter another way.
  if (search !== undefined) return { rows: mine, withGames: undefined };
  const filter = where && where.length <= LONGEST ? onGame(where) : undefined;
  if (where && (filter === undefined || filter.length > LONGEST)) return { rows: mine, withGames: undefined };

  const kept = filter === undefined ? mine : mine.narrow(filter).with({ written });
  const own = (fields.length > 0 ? fields : ["id"]).map((field) => `game.${field}`);
  if (exclude?.length || games.pageRows() < MAX_LIMIT || own.join().length > LONGEST)
    return { rows: kept, withGames: undefined };
  const others = rows.state.fields.filter((field) => field !== "game");
  return { rows: kept, withGames: kept.with({ fields: [...others, ...own] }) };
}
