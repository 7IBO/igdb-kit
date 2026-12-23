// The examples of the guides that Try it runs for real, on the server, with
// igdb-kit's own client: each one is the code its block shows, so the answer
// and the list of requests are the library's, not a copy. Only these run.
import {
  ageRating,
  ageRatingFields,
  companies,
  companyFields,
  formatReleaseDate,
  localizedName,
  localizedNameFields,
  ratingFields,
  ratingOf,
  releaseDate,
  releaseDateFields,
  storeLinkFields,
  storeLinks,
} from "../../packages/igdb-kit/src/game/index.ts";
import {
  and,
  ExternalGameSource,
  GameType,
  type IGDBClient,
  imageUrl,
  Platform,
  PopularityType,
  ReleaseDateRegion,
  Theme,
} from "../../packages/igdb-kit/src/index.ts";

/** `part` names what runs when the block holds more than one example. */
type Demo = { find: string; part?: string; run: (igdb: IGDBClient) => Promise<unknown> };

export const DEMOS: Record<string, Demo> = {
  "first-query": {
    find: '.sort("total_rating_count", "desc")\n  .limit(2)',
    run: (igdb) =>
      igdb.games
        .select("name", "first_release_date", "cover.image_id")
        .where((g) => g.platforms.any(Platform.PlayStation5))
        .sort("total_rating_count", "desc")
        .limit(2)
        .execute(),
  },
  exclude: {
    find: '.exclude("summary", "storyline", "cover.url")',
    run: (igdb) =>
      igdb.games.select("*", "cover.*").exclude("summary", "storyline", "cover.url").limit(2).execute(),
  },
  combined: {
    find: "g.game_type.in(GameType.MainGame, GameType.Remake, GameType.Remaster)",
    run: (igdb) =>
      igdb.games
        .select("name", "first_release_date")
        .where((g) =>
          and(
            g.game_type.in(GameType.MainGame, GameType.Remake, GameType.Remaster),
            g.version_parent.isNull(),
            g.platforms.any(Platform.PlayStation5, Platform.PCMicrosoftWindows),
            g.themes.none(Theme.Erotic),
          ),
        )
        .limit(10)
        .execute(),
  },
  upcoming: {
    find: "const upcoming = await igdb.release_dates",
    part: "upcoming",
    run: (igdb) =>
      igdb.release_dates
        .select("date", "human", "game.name")
        .where((r) => r.date.gte(new Date()))
        .sort("date", "asc")
        .limit(10)
        .execute(),
  },
  best: {
    find: "const best = await igdb.games",
    run: (igdb) =>
      igdb.games
        .select("name", "total_rating")
        .where((g) => and(g.mainGames(), g.total_rating_count.gte(500)))
        .sort("total_rating", "desc")
        .limit(20)
        .execute(),
  },
  "game-page": {
    find: "const release = releaseDate(game, { locale });\nconst stores = ",
    part: "page",
    run: async (igdb) => {
      const locale = "fr-FR";
      const game = await igdb.games
        .select(
          "cover.image_id",
          ...localizedNameFields(),
          ...releaseDateFields(),
          ...companyFields("name"),
          ...storeLinkFields(),
          ...ratingFields(),
          ...ageRatingFields(),
        )
        .findByIdOrThrow(1942);
      const release = releaseDate(game, { locale });
      return {
        title: localizedName(game, locale)?.name,
        cover: imageUrl(game.cover?.image_id, "cover_big"),
        released: release && formatReleaseDate(release, { locale }),
        studios: companies(game).developers.map((studio) => studio.name),
        stores: storeLinks(game, { locale, stores: ["steam", "playstation"] }).map((link) => link.url),
        score: ratingOf(game, { minCount: 5 })?.value,
        age: ageRating(game, { locale })?.label,
      };
    },
  },
  "search-witcher": {
    find: 'igdb.searchAll("witcher"',
    run: (igdb) =>
      igdb.searchAll("witcher", {
        kinds: ["game"],
        limit: 5,
        select: { game: ["slug", "cover.image_id"] },
      }),
  },
  "search-known": {
    find: 'const known = await igdb.searchAll("souls"',
    part: "known",
    run: async (igdb) => {
      const known = await igdb.searchAll("souls", {
        kinds: ["game"],
        limit: 100,
        select: { game: ["total_rating_count"] },
      });
      known.sort((a, b) => (b.game.total_rating_count ?? 0) - (a.game.total_rating_count ?? 0));
      return known;
    },
  },
  "search-zelda": {
    find: 'const onSwitch = await igdb.searchAll("zelda"',
    run: (igdb) =>
      igdb.searchAll("zelda", {
        kinds: ["game"],
        where: { game: (g) => g.platforms.any(Platform.NintendoSwitch) },
      }),
  },
  steam: {
    find: 'findByExternalIds(ExternalGameSource.Steam, ["292030", "570"])',
    run: async (igdb) =>
      Object.fromEntries(
        await igdb.games
          .select("name", "cover.image_id")
          .findByExternalIds(ExternalGameSource.Steam, ["292030", "570"]),
      ),
  },
  concepts: {
    find: 'findByExternalIds(ExternalGameSource.PlaystationStoreUS, ["201930", "204794"])',
    run: async (igdb) =>
      Object.fromEntries(
        await igdb.games
          .select("name", "game_type", "version_parent")
          .findByExternalIds(ExternalGameSource.PlaystationStoreUS, ["201930", "204794"]),
      ),
  },
  match: {
    find: '.match({ name: "DARK SOULS™ III"',
    run: (igdb) =>
      igdb.games.select("name").match({ name: "DARK SOULS™ III", platforms: ["PS4"], year: 2016 }),
  },
  popular: {
    find: "const trending = await igdb.games",
    run: (igdb) =>
      igdb.games
        .select("name", "cover.image_id")
        .where((g) => g.mainGames())
        .limit(20)
        .popular(PopularityType.IGDBPlaying),
  },
  awaited: {
    find: "const awaited = await igdb.games",
    run: (igdb) =>
      igdb.games
        .select("name", "first_release_date")
        .where((g) => g.first_release_date.gt(new Date()))
        .limit(20)
        .popular(PopularityType.IGDBWantToPlay),
  },
  weighted: {
    find: ".weightedPopular({\n    [PopularityType.IGDBPlaying]: 0.5",
    run: (igdb) =>
      igdb.games
        .select("name")
        .limit(20)
        .weightedPopular({
          [PopularityType.IGDBPlaying]: 0.5,
          [PopularityType.Twitch24hrHoursWatched]: 0.5,
        }),
  },
  releases: {
    find: "const october = await igdb.games",
    run: (igdb) =>
      igdb.games
        .select("name", "cover.image_id")
        .where((g) => g.game_type.eq(GameType.MainGame))
        .releases({
          from: "2026-10-01",
          to: "2026-11-01",
          platforms: [Platform.PlayStation5, Platform.PCMicrosoftWindows],
          regions: [ReleaseDateRegion.Europe],
        }),
  },
  "time-to-beat": {
    find: '.select("normally")\n  .findByGames([1942, 1020])',
    run: async (igdb) =>
      Object.fromEntries(await igdb.game_time_to_beats.select("normally").findByGames([1942, 1020])),
  },
  "first-dates": {
    find: '.select("human")\n  .sort("date")\n  .limit(1)\n  .findByGames([1942, 1020])',
    run: async (igdb) =>
      Object.fromEntries(
        await igdb.release_dates.select("human").sort("date").limit(1).findByGames([1942, 1020]),
      ),
  },
  subsidiaries: {
    find: 'igdb.companies.select("name").findBy("parent", [104])',
    run: async (igdb) => Object.fromEntries(await igdb.companies.select("name").findBy("parent", [104])),
  },
  family: {
    find: '.select("name", "cover.image_id").family(1942)',
    run: (igdb) => igdb.games.select("name", "cover.image_id").family(1942),
  },
  catalog: {
    find: '.catalog(1012, { roles: ["developer"] })',
    run: async (igdb) => {
      const [zelda, fromSoftware] = await Promise.all([
        igdb.games.select("name").series(106, { subseries: true }),
        igdb.games.select("name").catalog(1012, { roles: ["developer"] }),
      ]);
      return { zelda, fromSoftware };
    },
  },
  view: {
    find: "const witcher = await gamePage.findById(1942)",
    run: (igdb) =>
      igdb
        .defineView("games", {
          select: ["name", "cover.image_id"],
          with: {
            playtime: igdb.game_time_to_beats.select("normally"),
            characters: igdb.characters.select("name"),
            editions: igdb.games.select("name").linkedBy("version_parent"),
          },
        })
        .findById(1942),
  },
  expand: {
    find: 'const full = await igdb.expand(rows, "platforms"',
    run: (igdb) =>
      igdb.expand(
        [{ title: "The Witcher 3", platforms: [48, 6] }],
        "platforms",
        igdb.platforms.select("name"),
      ),
  },
};

/** The demo a code block runs, found by a line only its code holds. */
export const demoFor = (code: string) => Object.entries(DEMOS).find(([, d]) => code.includes(d.find))?.[0];
