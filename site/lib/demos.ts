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
  "game-page": {
    find: "const release = releaseDate(game, { locale });\n\nconst page = {",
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
        kinds: ["game", "character", "collection"],
        select: { game: ["cover.image_id", "first_release_date"], character: ["mug_shot.image_id"] },
        limit: 10,
      }),
  },
  "search-zelda": {
    find: 'const onSwitch = await igdb.searchAll("zelda"',
    run: (igdb) =>
      igdb.searchAll("zelda", {
        kinds: ["game"],
        where: { game: (g) => g.platforms.named("Switch").and(g.first_release_date.gte(new Date(2017, 0))) },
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
  match: {
    find: '.match({ name: "DARK SOULS™ III"',
    run: (igdb) =>
      igdb.games.select("name").match({ name: "DARK SOULS™ III", platforms: ["PS4"], year: 2016 }),
  },
  popular: {
    find: "const trending = await igdb.games",
    part: "trending",
    run: (igdb) =>
      igdb.games
        .select("name", "cover.image_id")
        .where((g) => g.game_type.eq(GameType.MainGame))
        .limit(20)
        .popular(PopularityType.IGDBPlaying),
  },
  weighted: {
    find: ".weightedPopular({ [PopularityType.IGDBWantToPlay]: 0.5",
    run: (igdb) =>
      igdb.games
        .select("name")
        .limit(20)
        .weightedPopular({
          [PopularityType.IGDBWantToPlay]: 0.5,
          [PopularityType.Steam24hrPeakPlayers]: 0.5,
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
    find: 'igdb.game_time_to_beats.select("normally").findByGames([1942, 1020])',
    part: "timeToBeat",
    run: async (igdb) =>
      Object.fromEntries(await igdb.game_time_to_beats.select("normally").findByGames([1942, 1020])),
  },
  family: {
    find: '.select("name", "cover.image_id").family(1942)',
    run: async (igdb) => {
      const [family, zelda, fromSoftware, ubisoft] = await Promise.all([
        igdb.games.select("name", "cover.image_id").family(1942),
        igdb.games.select("name").series(106, { subseries: true }),
        igdb.games.select("name").catalog(1012, { roles: ["developer"] }),
        igdb.games.select("name").catalog(104, { includeSubsidiaries: true }),
      ]);
      return { family, zelda, fromSoftware, ubisoft };
    },
  },
  view: {
    find: "const witcher = await gamePage.findById(1942)",
    part: "witcher",
    run: (igdb) =>
      igdb
        .defineView("games", {
          select: ["name", "cover.image_id", "platforms.name"],
          with: {
            timeToBeat: igdb.game_time_to_beats.select("normally", "completely"),
            characters: igdb.characters.select("name", "mug_shot.image_id"),
            events: igdb.events.select("name", "start_time"),
          },
        })
        .findById(1942),
  },
  expand: {
    find: "const withPlatforms = await igdb.expand",
    run: async (igdb) => {
      const games = await igdb.games.select("name", "platforms", "genres").limit(500);
      return igdb.expand(games, "platforms", igdb.platforms.select("name", "abbreviation"));
    },
  },
};

/** The demo a code block runs, found by a line only its code holds. */
export const demoFor = (code: string) => Object.entries(DEMOS).find(([, d]) => code.includes(d.find))?.[0];
