import type { createIGDB, PopularityTypeId } from "../../src";

const LONGEST = 120_000;

/**
 * Waits until IGDB has rows for these popularity measures. Once a day it calculates each one again, and
 * some are empty for a minute meanwhile: a test that reads one would find no game.
 */
export async function measured(
  igdb: ReturnType<typeof createIGDB>,
  ...types: PopularityTypeId[]
): Promise<void> {
  const start = Date.now();
  for (;;) {
    const counts = await Promise.all(
      types.map((type) => igdb.popularity_primitives.where((p) => p.popularity_type.eq(type)).count()),
    );
    const empty = types.filter((_, i) => counts[i] === 0);
    if (!empty.length) return;
    if (Date.now() - start > LONGEST)
      throw new Error(`IGDB shows no row for these popularity types: ${empty.join(", ")}`);
    await Bun.sleep(5000);
  }
}
