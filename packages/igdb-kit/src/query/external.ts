import { chunk } from "../core/util";
import type { EndpointName } from "../generated/schema";
import type { ExecuteOptions, Query } from "./query";
import { literal } from "./where";

/** @internal One row of `external_games`: a product of a store, with its game or the id of its game. */
export interface ExternalRow<R> {
  id: number;
  uid?: string;
  game?: number | R;
}

/** Uids asked for at a time: one can have several rows, per platform or edition, and a page holds 500. */
const UIDS = 100;

/**
 * @internal The game of each of these uids: of its rows, the first whose game passes the caller's
 * filter. A uid without one is left out.
 */
export async function gamesByUid<R>(
  /** The rows of one store in `external_games`, each with its game or its id. */
  products: Query<EndpointName, ExternalRow<R>>,
  /**
   * The games these ids name that pass the caller's filter, with its selected fields; `undefined`
   * when each product comes with its game, already filtered.
   */
  findGames: ((ids: number[]) => Promise<R[]>) | undefined,
  uids: readonly string[],
  execute: ExecuteOptions,
): Promise<Map<string, R>> {
  const found = new Map<string, (number | R)[]>();
  await Promise.all(
    chunk(uids, UIDS).map(async (some) => {
      const rows = products
        .where(`uid = (${some.map(literal).join(",")})`)
        .with({ expectedRows: some.length * 1.5 });
      for await (const { uid, game } of rows.iterate(execute)) {
        if (uid === undefined || game === undefined) continue;
        const games = found.get(uid);
        if (games === undefined) found.set(uid, [game]);
        else games.push(game);
      }
    }),
  );
  const read =
    findGames === undefined || found.size === 0
      ? []
      : await findGames([...found.values()].flat() as number[]);
  const byId = new Map(read.map((game) => [(game as { id: number }).id, game]));
  return new Map(
    uids.flatMap((uid) => {
      const games = (found.get(uid) ?? []).map((game) => (typeof game === "number" ? byId.get(game) : game));
      const game = games.find((game) => game !== undefined);
      return game === undefined ? [] : [[uid, game] as const];
    }),
  );
}
