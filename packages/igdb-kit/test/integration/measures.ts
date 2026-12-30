import { type createIGDB, PopularityType } from "../../src";

const { IGDBVisits, IGDBWantToPlay, IGDBPlaying, Steam24hrPeakPlayers } = PopularityType;
const { SteamGlobalTopSellers, SteamMostWishlistedUpcoming } = PopularityType;
const READ = [
  IGDBVisits,
  IGDBWantToPlay,
  IGDBPlaying,
  Steam24hrPeakPlayers,
  SteamGlobalTopSellers,
  SteamMostWishlistedUpcoming,
];

/**
 * Waits until IGDB shows rows for every popularity measure that the tests read. It writes each one again
 * once a day, and Visits has no row at all for a minute meanwhile: the tests would then find empty lists.
 */
export async function measured(igdb: ReturnType<typeof createIGDB>): Promise<void> {
  for (let tries = 0; ; tries++) {
    const counts = await Promise.all(
      READ.map((type) => igdb.popularity_primitives.where((p) => p.popularity_type.eq(type)).count()),
    );
    const empty = READ.filter((_, i) => counts[i] === 0);
    if (!empty.length) return;
    if (tries === 24) throw new Error(`IGDB shows no row for these popularity types: ${empty.join(", ")}`);
    await Bun.sleep(5000);
  }
}
