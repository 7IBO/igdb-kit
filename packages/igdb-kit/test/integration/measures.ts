import { type createIGDB, PopularityType } from "../../src";

const LONGEST = 120_000;

/**
 * Waits until IGDB has rows for these popularity measures. Once a day it calculates each one again, and
 * some are empty for a minute meanwhile: a test that reads one would find no game.
 */
export async function measured(
  igdb: ReturnType<typeof createIGDB>,
  ...measures: (keyof typeof PopularityType)[]
): Promise<void> {
  const start = Date.now();
  for (;;) {
    const counts = await Promise.all(
      measures.map((name) =>
        igdb.popularity_primitives.where((p) => p.popularity_type.eq(PopularityType[name])).count(),
      ),
    );
    const empty = measures.filter((_, i) => counts[i] === 0);
    if (!empty.length) return;
    if (Date.now() - start > LONGEST)
      throw new Error(`IGDB has had no row for two minutes in: ${empty.join(", ")}`);
    await Bun.sleep(5000);
  }
}
