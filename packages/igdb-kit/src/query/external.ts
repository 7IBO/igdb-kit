import type { EndpointName } from "../generated/schema";
import { chunk } from "./popularity";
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
 * @internal The game of each of these uids, those of its first row. A uid without a game that passes
 * the caller's filter is left out.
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
  const found = new Map<string, number | R>();
  await Promise.all(
    chunk(uids, UIDS).map(async (some) => {
      const rows = products
        .where(`uid = (${some.map(literal).join(",")})`)
        .with({ expectedRows: some.length * 1.5 });
      for await (const { uid, game } of rows.iterate(execute)) {
        if (uid !== undefined && game !== undefined && !found.has(uid)) found.set(uid, game);
      }
    }),
  );
  const games =
    findGames === undefined || found.size === 0
      ? undefined
      : new Map((await findGames([...found.values()] as number[])).map((game) => [idOf(game), game]));
  return new Map(
    uids.flatMap((uid) => {
      const row = found.get(uid);
      const game = typeof row === "number" ? games?.get(row) : row;
      return game === undefined ? [] : [[uid, game] as const];
    }),
  );
}

const idOf = (row: unknown) => (row as { id: number }).id;
