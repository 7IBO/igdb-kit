import { type EndpointName, entities } from "../generated/schema";
import { MAX_LIMIT, type Query } from "./query";

/** What a `where` is made of, as igdb-kit writes it. Anything else is left to the games themselves. */
const TOKEN = /\s*("(?:[^"\\]|\\.)*"|[A-Za-z_][\w.]*|-?\d+|!=|[<>]=?|[=~&|*,()[\]{}])/y;
const LITERALS = new Set(["null", "true", "false"]);
const OPERATORS = new Set(["=", "!=", ">", ">=", "<", "<=", "~", "&", "|"]);

/**
 * @internal The filter of a games query as a row that points to a game says it: `rating >= 90` is
 * `game.rating >= 90` on `release_dates`. `undefined` for a filter that only the games answer: beyond
 * one more relation (`involved_companies.company.country`), IGDB finds fewer rows there, or none,
 * without an error.
 *
 * `rating != 80` keeps the games without a rating on `games`, but not through `game.`, where they are
 * asked for by name.
 */
export function onGame(where: string): string | undefined {
  const tokens: string[] = [];
  const text = where.trimEnd();
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.length) {
    const token = TOKEN.exec(text)?.[1];
    if (token === undefined) return undefined;
    tokens.push(token);
  }

  let out = "";
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i] as string;
    if (!/^[A-Za-z_]/.test(token) || LITERALS.has(token)) {
      out += OPERATORS.has(token) ? ` ${token} ` : token;
      continue;
    }
    const [field = "", inner, ...further] = token.split(".");
    if (entities.Game?.[field] === undefined || further.length > 0) return undefined;
    const differs = inner === undefined && tokens[i + 1] === "!=" && tokens[i + 2] !== "null";
    const end = differs ? valueEnd(tokens, i + 2) : i;
    if (end === undefined) return undefined;
    if (end === i) out += `game.${token}`;
    else out += `(game.${token} = null | game.${token} != ${tokens.slice(i + 2, end + 1).join("")})`;
    i = end;
  }
  return out;
}

/** Where the value that starts at `start` ends: a list up to its bracket, a text with its stars. */
function valueEnd(tokens: readonly string[], start: number): number | undefined {
  const close = { "(": ")", "[": "]", "{": "}" }[tokens[start] ?? ""];
  if (close !== undefined) {
    const end = tokens.indexOf(close, start);
    return end === -1 ? undefined : end;
  }
  const value = tokens[start] === "*" ? start + 1 : start;
  if (tokens[value] === undefined) return undefined;
  return tokens[value + 1] === "*" ? value + 1 : value;
}

/** @internal Rows that point to a game, and whether each one comes with that game as selected. */
export interface RowsOfGames<T> {
  rows: Query<EndpointName, T>;
  /** False when `game` is only an id: the games are still to be read, and filtered. */
  withGames: boolean;
}

/**
 * @internal The query `rows`, whose rows point to a game by `game`, for the games that `games` selects
 * and filters. Its rows are kept to those games when the filter can be said there, and come with them:
 * one request where the rows, then their games, take two.
 *
 * The games are better read on their own with an `exclude` (IGDB ignores it there) and with fields so
 * heavy that a game repeated on several rows would cost more than a request. A row whose game IGDB
 * deleted comes back without it.
 */
export function rowsOfGames<T>(rows: Query<EndpointName, T>, games: Query<"games", unknown>): RowsOfGames<T> {
  const { fields, exclude, where, search, lookups, cacheTtlMs } = games.state;
  const mine = rows.with({ cacheTtlMs });
  // Beside a `search`, IGDB reads the same filter another way.
  if (search !== undefined || lookups?.length) return { rows: mine, withGames: false };
  const filter = where === undefined ? undefined : onGame(where);
  if (where !== undefined && filter === undefined) return { rows: mine, withGames: false };

  const kept = filter === undefined ? mine : mine.where(filter);
  if (exclude?.length) return { rows: kept, withGames: false };
  const joined = kept.with({
    fields: [
      ...rows.state.fields.filter((field) => field !== "game"),
      ...(fields.length > 0 ? fields : ["id"]).map((field) => `game.${field}`),
    ],
  });
  return joined.pageRows() < MAX_LIMIT ? { rows: kept, withGames: false } : { rows: joined, withGames: true };
}
