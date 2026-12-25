import { type EndpointName, entities } from "../generated/schema";
import { MAX_LIMIT, type Query } from "./query";

/** What a `where` is made of, as igdb-kit writes it. Anything else is left to the games themselves. */
const TOKEN = /\s*("(?:[^"\\]|\\.)*"|[A-Za-z_][\w.]*|-?\d+|!=|[<>]=?|[=~&|*,()[\]{}])/y;
const LITERALS = new Set(["null", "true", "false"]);
const OPERATORS = new Set(["=", "!=", ">", ">=", "<", "<=", "~", "&", "|"]);

/**
 * @internal The filter of a games query as a row that points to a game says it: `rating >= 90` is
 * `game.rating >= 90` on `release_dates`. `undefined` for a filter that is better asked of the games:
 * a field of another table (`genres.name`), one relation further there, can take IGDB 27 seconds.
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
    if (entities.Game?.[token] === undefined) return undefined;
    const end = tokens[i + 1] === "!=" && tokens[i + 2] !== "null" ? valueEnd(tokens, i + 2) : i;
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

/**
 * @internal The query `rows`, whose rows point to a game by `game`, with that game in each row as
 * `games` selects and filters it: one request where the rows, then their games, take two.
 * `undefined` when the games are better read on their own: a filter that only they answer, names to
 * look up, an `exclude` (IGDB ignores it there), or fields so heavy that a game repeated on several
 * rows would cost more than a request.
 *
 * A row whose game IGDB deleted comes back without `game`.
 */
export function withGame<T>(
  rows: Query<EndpointName, T>,
  games: Query<"games", unknown>,
): Query<EndpointName, T> | undefined {
  const { fields, exclude, where, search, lookups, cacheTtlMs } = games.state;
  if (exclude?.length || search !== undefined || lookups?.length) return undefined;
  const filter = where === undefined ? undefined : onGame(where);
  if (where !== undefined && filter === undefined) return undefined;
  const joined = rows.with({
    fields: [
      ...rows.state.fields.filter((field) => field !== "game"),
      ...(fields.length > 0 ? fields : ["id"]).map((field) => `game.${field}`),
    ],
    cacheTtlMs,
  });
  if (joined.pageRows() < MAX_LIMIT) return undefined;
  return filter === undefined ? joined : joined.where(filter);
}
