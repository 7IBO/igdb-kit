import { QueryError } from "../core/errors";
import { chunk, shown } from "../core/util";
import type { EndpointName } from "../generated/schema";
import { idsOfNames, type RowsOfGames, rowsOfGames } from "./on-game";
import { type ExecuteOptions, type GamesQuery, Query, type QueryRunner, toId } from "./query";
import { literal } from "./where";

/** One row of `external_games`: a product of a store, with its game or the id of its game. */
interface ExternalRow<R> {
  id: number;
  uid?: string;
  game?: number | R;
}

/** Uids asked for at a time: one can have several rows, per platform or edition, and a page holds 500. */
const UIDS = 100;

/** @internal `igdb.games.findByExternalIds()`. */
export async function findByExternalIds<R>(
  query: GamesQuery<R>,
  runner: QueryRunner,
  source: number,
  uids: readonly (string | number)[],
  execute: ExecuteOptions,
): Promise<Map<string, R>> {
  const products = new Query<EndpointName, ExternalRow<R>>(runner, "external_games", {
    fields: ["uid", "game"],
    where: `external_game_source = ${toId(source)}`,
  });
  if (!Array.isArray(uids))
    throw new QueryError(`findByExternalIds() takes a list of ids, got ${shown(uids)}`);
  if (uids.length === 0) return new Map();
  const games = query.with(await idsOfNames(query, runner, execute));
  return gamesByUid<R>(
    rowsOfGames(products, games),
    (ids) => games.findByIds(ids).execute(execute),
    [...new Set(uids.map(String))],
    execute,
  );
}

/**
 * The game of each of these uids: of its rows, the first whose game passes the caller's filter. A uid
 * without one is left out.
 */
async function gamesByUid<R>(
  /** The rows of one store in `external_games`. */
  { rows, withGames }: RowsOfGames<ExternalRow<R>>,
  /** The games these ids name that pass the caller's filter, with its selected fields. */
  findGames: (ids: number[]) => Promise<R[]>,
  uids: readonly string[],
  execute: ExecuteOptions,
): Promise<Map<string, R>> {
  const products = withGames ?? rows;
  const found = new Map<string, (number | R)[]>();
  await Promise.all(
    chunk(uids, UIDS).map(async (some) => {
      const page = products
        .narrow(`uid = (${some.map(literal).join(",")})`)
        .with({ expectedRows: some.length * 1.5 });
      for await (const { uid, game } of page.iterate(execute)) {
        if (uid === undefined || game === undefined) continue;
        const games = found.get(uid);
        if (games === undefined) found.set(uid, [game]);
        else games.push(game);
      }
    }),
  );
  // In the order of the uids, whichever page came first: `cache()` then finds the same question.
  const ids = uids.flatMap((uid) => found.get(uid) ?? []).filter((game) => typeof game === "number");
  const read = ids.length > 0 ? await findGames(ids) : [];
  const byId = new Map(read.map((game) => [(game as { id: number }).id, game]));
  return new Map(
    uids.flatMap((uid) => {
      const games = (found.get(uid) ?? []).map((game) => (typeof game === "number" ? byId.get(game) : game));
      const game = games.find((game) => game !== undefined);
      return game === undefined ? [] : [[uid, game] as const];
    }),
  );
}
