// The examples of the guides, and that of the page of the enums, that Try it
// runs for real, on the server, with igdb-kit's own client: scripts/prebuild.ts
// writes what runs from the code of their block, so the answer and the list of
// requests are those of the code its reader has. Only these run.

/**
 * `find` is a line that only its code holds. `answer` says what the answer
 * shows, where the code goes on after it or reads a part of it: what holds it,
 * by the names of the code, igdb-kit's and the one by hand.
 */
type Demo = { find: string; answer?: string };

export const DEMOS: Record<string, Demo> = {
  "first-query": { find: '.sort("total_rating_count", "desc")\n  .limit(2)' },
  "ps5-games": { find: '.sort("total_rating_count", "desc")\n  .limit(20)' },
  cards: { find: "const cards = await igdb.games" },
  exclude: { find: '.exclude("summary", "storyline", "cover.url")' },
  combined: { find: "g.platforms.any(Platform.PlayStation5, Platform.PCMicrosoftWindows)" },
  upcoming: { find: "const upcoming = await igdb.release_dates", answer: "upcoming" },
  best: { find: "const best = await igdb.games" },
  "game-page": { find: "const release = releaseDate(game, { locale });\nconst stores = ", answer: "page" },
  banner: { find: "const { game, logos } = await igdb.batch({" },
  "search-witcher": { find: 'igdb.searchAll("witcher"', answer: "hits" },
  "search-known": { find: 'const known = await igdb.searchAll("souls"', answer: "known" },
  "search-zelda": { find: 'const onSwitch = await igdb.searchAll("zelda"' },
  steam: { find: 'findByExternalIds(ExternalGameSource.Steam, ["292030", "570"])', answer: "games" },
  concepts: {
    find: 'findByExternalIds(ExternalGameSource.PlaystationStoreUS, ["201930", "204794"])',
    answer: "games",
  },
  match: { find: '.match({ name: "DARK SOULS™ III"', answer: "{ best, next }" },
  "match-psn": { find: '.match({ name: "ELDEN RING PS4 & PS5"' },
  popular: { find: "const trending = await igdb.games", answer: "trending" },
  awaited: { find: "const awaited = await igdb.games" },
  weighted: { find: ".weightedPopular({\n    [PopularityType.IGDBPlaying]: 0.5" },
  releases: { find: "const january = await igdb.games", answer: "january" },
  "time-to-beat": { find: '.select("normally")\n  .findByGames([1942, 1020])', answer: "times" },
  "first-dates": {
    find: '.select("human")\n  .sort("date")\n  .limit(1)\n  .findByGames([1942, 1020])',
    answer: "first",
  },
  subsidiaries: { find: 'igdb.companies.select("name").findBy("parent", [104])', answer: "studios" },
  family: { find: '.select("name", "cover.image_id").family(1942)', answer: "family" },
  catalog: { find: '.catalog(1012, { roles: ["developer"] })', answer: "{ zelda, fromSoftware }" },
  view: { find: "const witcher = await gamePage.findById(1942)", answer: "witcher" },
  expand: { find: 'const full = await igdb.expand(rows, "platforms"', answer: "full" },
  together: { find: "const [game, genres] = await Promise.all([", answer: "{ game, genres }" },
  batch: { find: "const { top, total } = await igdb.batch({", answer: "{ top, total }" },
  keep: { find: 'igdb.genres.select("name").limit(50).cache(' },
  timeout: { find: '.search("zelda")\n  .execute({ signal' },
  "condition-as-text": { find: '.where("rating >= 90")' },
  "condition-typed": { find: ".where((g) => and(g.rating.gte(90), g.platforms.any(Platform.PlayStation5)))" },
  enums: { find: 'await igdb.games.select("name").where((g) => g.platforms.any(Platform.PlayStation5));' },
};

/** The demo a code block runs, found by a line only its code holds. */
export const demoFor = (code: string) => Object.entries(DEMOS).find(([, d]) => code.includes(d.find))?.[0];
