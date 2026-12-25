import { chunk } from "../core/util";
import type { RowsOfGames } from "./on-game";
import type { ExecuteOptions } from "./query";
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
        .where(`uid = (${some.map(literal).join(",")})`)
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
