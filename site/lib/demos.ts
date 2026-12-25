// The examples of the guides, and that of the page of the enums, that Try it
// runs for real, on the server, with igdb-kit's own client: each one is the
// code its block shows, so the answer and the list of requests are the
// library's, not a copy. Only these run.
import {
  ageRating,
  ageRatingFields,
  bestImage,
  bestImageFields,
  bestLogo,
  companies,
  companyFields,
  formatReleaseDate,
  localizedName,
  localizedNameFields,
  logoFields,
  ratingFields,
  ratingOf,
  releaseDate,
  releaseDateFields,
  storeLinkFields,
  storeLinks,
} from "../../packages/igdb-kit/src/game/index.ts";
import {
  and,
  defineSelection,
  ExternalGameSource,
  GameType,
  type IGDBClient,
  imageUrl,
  Platform,
  PopularityType,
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
  "ps5-games": {
    find: '.sort("total_rating_count", "desc")\n  .limit(20)',
    run: (igdb) =>
      igdb.games
        .select("name", "cover.image_id")
        .where((g) => g.platforms.any(Platform.PlayStation5))
        .sort("total_rating_count", "desc")
        .limit(20)
        .execute(),
  },
  cards: {
    find: "const cards = await igdb.games",
    run: (igdb) => {
      const gameCard = defineSelection("games", "name", "cover.image_id");
      return igdb.games
        .select(...gameCard)
        .limit(20)
        .execute();
    },
  },
  exclude: {
    find: '.exclude("summary", "storyline", "cover.url")',
    run: (igdb) => igdb.games.select("*", "cover.*").exclude("summary", "storyline", "cover.url").execute(),
  },
  combined: {
    find: "g.platforms.any(Platform.PlayStation5, Platform.PCMicrosoftWindows)",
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
  banner: {
    find: "const { game, logos } = await igdb.batch({",
    run: async (igdb) => {
      const { game, logos } = await igdb.batch({
        game: igdb.games.select("name", ...bestImageFields()).findByIdOrThrow(1942),
        logos: igdb.logos.select(...logoFields()).findByGames([1942]),
      });
      const banner = bestImage(game, { prefer: "background" });
      const logo = bestLogo(logos.get(1942) ?? [], { on: "dark" });
      return {
        banner: imageUrl(banner?.image_id, "1080p"),
        logo: imageUrl(logo?.image_id, "logo_med", { format: "webp" }),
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
  "match-psn": {
    find: '.match({ name: "ELDEN RING PS4 & PS5"',
    run: (igdb) =>
      igdb.games.select("name").match({ name: "ELDEN RING PS4 & PS5", platforms: ["PS4", "PS5"] }),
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
    find: "const january = await igdb.games",
    run: (igdb) =>
      igdb.games
        .select("name", "slug", "cover.image_id")
        .where((g) => g.hypes.gte(5))
        .releases({ from: "2027-01-01", to: "2027-02-01" }),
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
    run: async (igdb) => ({
      zelda: await igdb.games.select("name").series(106, { subseries: true }),
      fromSoftware: await igdb.games.select("name").catalog(1012, { roles: ["developer"] }),
    }),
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
  together: {
    find: "const [game, genres] = await Promise.all([",
    run: async (igdb) => {
      const [game, genres] = await Promise.all([
        igdb.games.select("name").findById(1942),
        igdb.genres.select("name").limit(50),
      ]);
      return { game, genres };
    },
  },
  batch: {
    find: "const { top, total } = await igdb.batch({",
    run: (igdb) =>
      igdb.batch({
        top: igdb.games.select("name").sort("total_rating_count", "desc").limit(5),
        total: igdb.games.where((g) => g.total_rating.gte(90)).count(),
      }),
  },
  keep: {
    find: 'igdb.genres.select("name").limit(50).cache(',
    run: (igdb) =>
      igdb.genres
        .select("name")
        .limit(50)
        .cache(24 * 3600_000)
        .execute(),
  },
  timeout: {
    find: '.search("zelda")\n  .execute({ signal',
    run: (igdb) =>
      igdb.games
        .select("name")
        .search("zelda")
        .execute({ signal: AbortSignal.timeout(5000) }),
  },
  "condition-as-text": {
    find: '.where("rating >= 90")',
    run: (igdb) =>
      igdb.games.select("name", "rating").where("rating >= 90").sort("rating", "desc").limit(10).execute(),
  },
  "condition-typed": {
    find: ".where((g) => and(g.rating.gte(90), g.platforms.any(Platform.PlayStation5)))",
    run: (igdb) =>
      igdb.games
        .select("name", "rating")
        .where((g) => and(g.rating.gte(90), g.platforms.any(Platform.PlayStation5)))
        .sort("rating", "desc")
        .limit(10)
        .execute(),
  },
  enums: {
    find: 'await igdb.games.select("name").where((g) => g.platforms.any(Platform.PlayStation5));',
    run: (igdb) =>
      igdb.games
        .select("name")
        .where((g) => g.platforms.any(Platform.PlayStation5))
        .execute(),
  },
};

/** The demo a code block runs, found by a line only its code holds. */
export const demoFor = (code: string) => Object.entries(DEMOS).find(([, d]) => code.includes(d.find))?.[0];
