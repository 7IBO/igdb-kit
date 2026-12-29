// Compile-time tests: `tsc -p test/types` fails if an inferred type drifts.
import {
  AgeRatingContentDescriptionV2,
  and,
  artworkType,
  type CalendarRelease,
  type CompanyRole,
  type Condition,
  createIGDB,
  defineSelection,
  type EndpointName,
  ExternalGameSource,
  type GameLinkedEndpoint,
  type GameLinkedQuery,
  type GamesQuery,
  GameType,
  Genre,
  imageSrcSet,
  MAIN_GAME_TYPES,
  NetworkError,
  or,
  type PayloadTooLargeError,
  Platform,
  PopularityType,
  type Query,
  type QueryOf,
  type QueryRequest,
  type ReleaseCalendarEntry,
  ReleaseDateRegion,
  ReleaseDateStatus,
  type ResultOf,
  type SearchHit,
  type Task,
  type WhereRoot,
} from "../../src";
import type { Prettify } from "../../src/query/types";
import { type Equal, expectType } from "./helpers";

const igdb = createIGDB({ clientId: "x", clientSecret: "y" });

// Default: IGDB returns only ids.
type Bare = Awaited<typeof igdb.games>;
expectType<Equal<Bare, { id: number }[]>>();

// Scalars are optional (IGDB omits empty fields), relations are ids unless expanded.
const q1 = igdb.games.select("name", "rating", "genres", "cover", "first_release_date");
type R1 = Awaited<typeof q1>[number];
expectType<
  Equal<
    R1,
    {
      id: number;
      name?: string;
      rating?: number;
      genres?: number[];
      cover?: number;
      first_release_date?: number;
    }
  >
>();

// Expanded relations become nested objects, arrays stay arrays, nesting works at any depth.
const q2 = igdb.games.select("name", "cover.image_id", "platforms.name", "involved_companies.company.name");
type R2 = Awaited<typeof q2>[number];
expectType<
  Equal<
    R2,
    {
      id: number;
      name?: string;
      cover?: { id: number; image_id?: string };
      platforms?: { id: number; name?: string }[];
      involved_companies?: { id: number; company?: { id: number; name?: string } }[];
    }
  >
>();

// Selecting a relation and one of its fields expands it.
type R3 = Awaited<ReturnType<typeof igdb.games.select<"cover" | "cover.width">>>[number];
expectType<Equal<R3, { id: number; cover?: { id: number; width?: number } }>>();

// Wildcards.
const q4 = await igdb.games.select("*", "cover.*").first();
if (q4) {
  expectType<Equal<typeof q4.platforms, number[] | undefined>>();
  expectType<
    Equal<
      typeof q4.cover,
      | {
          id: number;
          alpha_channel?: boolean;
          animated?: boolean;
          checksum?: string;
          game?: number;
          game_localization?: number;
          height?: number;
          image_id?: string;
          image_type?: number;
          url?: string;
          width?: number;
        }
      | undefined
    >
  >();
  expectType<Equal<typeof q4.game_type, number | undefined>>();
  // @ts-expect-error fields IGDB replaced are not in the types
  q4.category;
}

// Each endpoint has the query class of its methods, kept through the builder.
expectType<Equal<typeof igdb.games, GamesQuery<{ id: number }>>>();
expectType<Equal<typeof igdb.release_dates, GameLinkedQuery<"release_dates", { id: number }>>>();
expectType<Equal<typeof igdb.platforms, Query<"platforms", { id: number }>>>();
expectType<Equal<QueryOf<"characters">, GameLinkedQuery<"characters", { id: number }>>>();
expectType<Equal<typeof q1, GamesQuery<R1>>>();
expectType<Equal<ReturnType<typeof q1.where>, GamesQuery<R1>>>();
igdb.games.select("name").limit(5).popular(PopularityType.IGDBVisits);
igdb.release_dates.select("date").sort("date").findByGames([1942]);
// @ts-expect-error popular() is only on games
igdb.release_dates.popular(PopularityType.IGDBVisits);
// @ts-expect-error findByGames() is only on endpoints that point to games
igdb.platforms.select("name").findByGames([1942]);

// catch() and finally() run a query like await.
const caught = await igdb.games.select("name").catch(() => null);
expectType<Equal<typeof caught, { id: number; name?: string }[] | null>>();
const counted = await igdb.games.count().finally(() => {});
expectType<Equal<typeof counted, number>>();

// Terminals.
expectType<Equal<Awaited<ReturnType<typeof q1.first>>, R1 | null>>();
expectType<Equal<Awaited<ReturnType<typeof q1.findById>>, R1 | null>>();
expectType<Equal<Awaited<ReturnType<typeof q1.findByIds>>, R1[]>>();
expectType<Equal<Awaited<ReturnType<typeof q1.findByIdOrThrow>>, R1>>();
expectType<Equal<Awaited<ReturnType<typeof q1.firstOrThrow>>, R1>>();
expectType<Equal<Awaited<ReturnType<typeof q1.count>>, number>>();
type Counted<R> = { data: R[]; total: number; offset: number; limit: number; hasMore: boolean };
expectType<Equal<Awaited<ReturnType<typeof q1.withCount>>, Counted<R1>>>();
for await (const g of q1.iterate()) expectType<Equal<typeof g, R1>>();

// A raw where works on a query typed over several endpoints, as in a loop that copies tables.
const copied = [
  "platforms",
  "platform_families",
  "game_types",
  "game_statuses",
  "external_game_sources",
  "release_date_regions",
  "release_date_statuses",
  "regions",
  "date_formats",
  "genres",
  "languages",
  "games",
  "external_games",
  "game_localizations",
  "release_dates",
  "popularity_primitives",
  "game_time_to_beats",
  "alternative_names",
  "covers",
  "websites",
] as const;
type Copied = (typeof copied)[number];
type Stored = { id: number; [field: string]: unknown };
declare const copiedName: Copied;
const copyQuery = igdb[copiedName].select("*").where("id > 1");
const copyPages: AsyncIterable<Stored[]> = copyQuery.sync({ concurrency: 4 });
const copyRows: Promise<Stored[]> = copyQuery.findByIds([1, 2]).execute();
const copyById: AsyncIterable<Stored[]> = copyQuery.sync({ ids: [1, 2] });
void [copyPages, copyRows, copyById];
// @ts-expect-error a typed builder needs one endpoint
copyQuery.where((r) => r.id.gt(1));
// @ts-expect-error covers and websites have no updated_at
copyQuery.sync({ since: "2026-01-01" });
const tracked = (name: "games" | "release_dates" | "popularity_primitives") =>
  igdb[name].select("*").where("id > 1").sync({ since: "2026-01-01" });
void tracked;
declare const anyName: EndpointName;
expectType<Equal<Awaited<ReturnType<ReturnType<(typeof igdb)[typeof anyName]["where"]>["count"]>>, number>>();
const generic = <E extends Copied>(name: E) => igdb[name].select("*").where("id > 1");
void generic;
expectType<
  Equal<Parameters<typeof igdb.games.where>[0], string | ((fields: WhereRoot<"games">) => Condition)>
>();

// A response too heavy for IGDB says which limit should pass.
expectType<Equal<PayloadTooLargeError["suggestedLimit"], number | undefined>>();

// raw() returns the data, or the data and IGDB's x-count with withCount.
const rawData = await igdb.raw<{ id: number }[]>("games", "fields id; limit 5;");
expectType<Equal<typeof rawData, { id: number }[]>>();
const rawPage = await igdb.raw<{ id: number }[]>("games", "fields id; limit 5;", { withCount: true });
expectType<Equal<typeof rawPage, { data: { id: number }[]; total: number | null }>>();
expectType<Equal<Awaited<ReturnType<typeof igdb.raw>>, unknown>>();
// An option left undefined, or a boolean known only at run time, works as in the other options.
const rawRows = await igdb.raw<{ id: number }[]>("games", "fields id;", { withCount: undefined });
expectType<Equal<typeof rawRows, { id: number }[]>>();
const rawEither = await igdb.raw<{ id: number }[]>("games", "fields id;", { withCount: Math.random() > 0.5 });
expectType<Equal<typeof rawEither, { id: number }[] | { data: { id: number }[]; total: number | null }>>();

// popular() and weightedPopular() throw on a cut list only when asked.
igdb.games.popular(PopularityType.IGDBVisits, { maxRows: 10_000, incomplete: "throw" });
igdb.games.weightedPopular({ [PopularityType.IGDBVisits]: 1 }, { incomplete: "partial" });
// @ts-expect-error "partial" or "throw"
igdb.games.popular(PopularityType.IGDBVisits, { incomplete: true });

// sync() takes ids on every endpoint, and since only where rows have updated_at.
for await (const page of igdb.covers.select("image_id").sync({ ids: [1, 2] }))
  expectType<Equal<typeof page, { id: number; image_id?: string }[]>>();
igdb.games.sync({ ids: 7, since: "2026-01-01" });
// @ts-expect-error covers have no updated_at
igdb.covers.sync({ ids: [1], since: "2026-01-01" });
// A first copy has no since yet: undefined is accepted.
declare const firstSince: Date | undefined;
igdb.games.sync({ since: firstSince });

// Chaining keeps the selection.
const q5 = q2
  .where((g) => g.rating.gte(80))
  .sort("rating", "desc")
  .limit(5);
expectType<Equal<Awaited<typeof q5>[number], R2>>();

// Invalid paths are compile errors.
// @ts-expect-error unknown field
igdb.games.select("nom");
// @ts-expect-error unknown nested field
igdb.games.select("cover.nope");
// @ts-expect-error scalar is not a relation
igdb.games.select("name.length");
// @ts-expect-error wildcard on a scalar
igdb.games.select("name.*");
// @ts-expect-error sort on a relation
igdb.games.sort("cover");
// @ts-expect-error sort on an unknown field
igdb.games.sort("popularity");
// @ts-expect-error IGDB ignores sort on a relation's field
igdb.games.sort("cover.width");

// search exists only on searchable endpoints.
igdb.games.search("zelda");
igdb.characters.search("mario");
// @ts-expect-error genres is not searchable
igdb.genres.search("rpg");

// Typed where.
igdb.games.where((g) => g.name.startsWith("Super"));
igdb.games.where((g) => g.platforms.any(6, 48));
igdb.games.where((g) => g.platforms.name.eq("PC"));
igdb.games.where((g) => g.cover.image_id.eq("abc"));
igdb.games.where((g) => g.game_type.eq(GameType.MainGame).and(g.platforms.any(Platform.PlayStation5)));
// Timestamp fields accept a Date, a date string or seconds, at any depth; other numbers do not.
igdb.games.where((g) => g.first_release_date.gte(new Date()));
igdb.games.where((g) => g.release_dates.date.lt(new Date(2030, 0, 1)));
igdb.games.where((g) => g.first_release_date.gte(1_700_000_000));
igdb.games.where((g) => g.first_release_date.between("2026-01-01", "2027-01-01"));
igdb.games.where((g) => g.release_dates.date.in("2026-10-20", new Date(), 1_790_000_000));
// @ts-expect-error rating is not a timestamp
igdb.games.where((g) => g.rating.gte(new Date()));
// @ts-expect-error rating is not a timestamp
igdb.games.where((g) => g.rating.between(1, 2));
// @ts-expect-error a string is not a number
igdb.games.where((g) => g.rating.gte("2026-01-01"));
// The hidden timestamp key never shows in results.
expectType<Equal<Extract<keyof NonNullable<typeof q4>, symbol>, never>>();
// @ts-expect-error string compared to a number
igdb.games.where((g) => g.rating.gte("80"));
// @ts-expect-error gt does not exist on strings
igdb.games.where((g) => g.name.gt(1));
// @ts-expect-error fields IGDB replaced are rejected: category -> game_type
igdb.games.where((g) => g.category.eq(0));
// @ts-expect-error same in select
igdb.games.select("category");
// @ts-expect-error and in sort
igdb.release_dates.sort("region");

// exclude() removes fields from the result, nested ones included, and only accepts selected fields.
const x1 = igdb.games
  .select("name", "summary", "cover.image_id", "cover.url", "platforms.*")
  .exclude("summary", "cover.url");
type X1 = Awaited<typeof x1>[number];
expectType<Equal<X1["cover"], { id: number; image_id?: string } | undefined>>();
expectType<Equal<"summary" extends keyof X1 ? true : false, false>>();
const x2 = igdb.games.select("*", "cover.*").exclude("storyline", "cover.checksum").exclude("cover.url");
type X2 = NonNullable<Awaited<ReturnType<typeof x2.first>>>;
expectType<Equal<Extract<keyof X2, "storyline">, never>>();
expectType<Equal<Extract<keyof NonNullable<X2["cover"]>, "url" | "checksum">, never>>();
expectType<Equal<X2["name"], string | undefined>>();
const x3 = igdb.games
  .select("name", "platforms.name", "platforms.abbreviation")
  .exclude("platforms.abbreviation");
expectType<
  Equal<
    Awaited<typeof x3>[number],
    { id: number; name?: string; platforms?: { id: number; name?: string }[] }
  >
>();
// @ts-expect-error not selected
igdb.games.select("name").exclude("summary");
// @ts-expect-error IGDB always returns id
igdb.games.select("*").exclude("id");
// @ts-expect-error an expanded relation is removed from select, not excluded
igdb.games.select("cover.*").exclude("cover");
// @ts-expect-error no wildcard in exclude
igdb.games.select("cover.*").exclude("cover.*");
// @ts-expect-error cover is not expanded
igdb.games.select("*").exclude("cover.url");

// Named filters on games, usable with and()/or().
igdb.games.where((g) => and(g.developedBy(908), g.rating.gte(80)));
igdb.games.where((g) => g.publishedBy(50, 248).or(g.developedBy(908)));
igdb.games.where((g) => g.developedBy("CD Projekt RED", "Square Enix"));
// @ts-expect-error ids and names can't be mixed
igdb.games.where((g) => g.developedBy(908, "Square Enix"));
igdb.games.where((g) =>
  g.releasedIn({
    platforms: Platform.PlayStation5,
    regions: [ReleaseDateRegion.Europe, ReleaseDateRegion.Japan],
    statuses: [ReleaseDateStatus.FullRelease, null],
    from: new Date(),
    to: "2030-01-01",
  }),
);
// @ts-expect-error the 0.4 names are gone
igdb.games.where((g) => g.releasedIn({ platform: 6 }));
// @ts-expect-error statuses are ids
igdb.games.where((g) => g.releasedIn({ statuses: ["full_release"] }));
// @ts-expect-error only on games
igdb.platforms.where((p) => p.developedBy(1));
// @ts-expect-error not on nested relations
igdb.games.where((g) => g.similar_games.developedBy(1));

// mainGames(), playableTogether(), named() and eq() ignoring case.
igdb.games.where((g) => and(g.mainGames({ includeUndated: false, requireCover: true }), g.rating.gt(80)));
igdb.games.where((g) => g.playableTogether({ platforms: [6, 48], players: 4, mode: "local", coop: true }));
// @ts-expect-error not a mode
igdb.games.where((g) => g.playableTogether({ mode: "lan" }));
// @ts-expect-error only on games
igdb.platforms.where((p) => p.mainGames());
igdb.games.where((g) =>
  or(g.platforms.named("PS5"), g.genres.named("RPG", "Shooter"), g.franchise.named("Zelda")),
);
igdb.games.where((g) => g.involved_companies.company.named("Nintendo"));
igdb.release_dates.where((r) => r.platform.named("PS5"));
// @ts-expect-error release dates have no name
igdb.games.where((g) => g.release_dates.named("x"));
// @ts-expect-error a name is text
igdb.games.where((g) => g.platforms.named(167));
igdb.games.where((g) => g.name.eq("zelda", { caseSensitive: false }));
// @ts-expect-error caseSensitive is only on text
igdb.games.where((g) => g.rating.eq(80, { caseSensitive: false }));

// searchAll() returns hits narrowed by kind, with the fields selected per kind.
const hits = await igdb.searchAll("zelda", {
  kinds: ["game", "character"],
  select: { game: ["cover.image_id", "first_release_date"], character: ["mug_shot.image_id"] },
});
for (const hit of hits) {
  expectType<Equal<typeof hit.kind, "game" | "character">>();
  expectType<Equal<typeof hit.matched, "name" | "alternative_name">>();
  if (hit.kind === "game") {
    expectType<
      Equal<
        typeof hit.game,
        { id: number; name?: string; cover?: { id: number; image_id?: string }; first_release_date?: number }
      >
    >();
  } else {
    expectType<
      Equal<typeof hit.character, { id: number; name?: string; mug_shot?: { id: number; image_id?: string } }>
    >();
  }
}
const all = await igdb.searchAll("mario");
expectType<Equal<(typeof all)[number]["kind"], "game" | "character" | "collection" | "platform" | "theme">>();
expectType<Equal<Extract<(typeof all)[number], { kind: "theme" }>["theme"], { id: number; name?: string }>>();
expectType<Equal<SearchHit<"platform">["platform"]["id"], number>>();
// @ts-expect-error unknown field of a character
igdb.searchAll("mario", { select: { character: ["nope"] } });
// @ts-expect-error companies are not in the search index
igdb.searchAll("ubisoft", { kinds: ["company"] });
// Game types: one id, several, or all; editions are kept with `includeEditions`.
igdb.searchAll("zelda", { gameTypes: GameType.Mod, includeEditions: true });
igdb.searchAll("zelda", { gameTypes: MAIN_GAME_TYPES });
igdb.games.where((g) => g.game_type.in(...MAIN_GAME_TYPES));
// Game hits filtered with the typed builder, on paths relative to the game.
igdb.searchAll("zelda", {
  where: { game: (g) => g.platforms.named("Switch").and(g.first_release_date.gte(new Date(2017, 0))) },
});
// So are the filters of `games.where()` that name what they do.
igdb.searchAll("zelda", { where: { game: (g) => g.developedBy("Nintendo").and(g.mainGames()) } });
// @ts-expect-error unknown field of a game
igdb.searchAll("zelda", { where: { game: (g) => g.nope.eq(1) } });
// @ts-expect-error a filter, not a string
igdb.searchAll("zelda", { where: { game: "platforms = (130)" } });

// Reference constants are values and the entity types of their endpoint at once.
const gameType: GameType = { id: 0, type: "Main Game" } as GameType;
expectType<Equal<typeof gameType.id, number>>();
// @ts-expect-error unknown field
igdb.games.where((g) => g.nope.eq(1));

// Every endpoint, including the newest ones, is on the client.
igdb.executables.select("*");
igdb.logos.select("*");
igdb.popularity_primitives.select("value", "popularity_type.name");

// A query, a view and a task go where a promise is asked, such as the queryFn of TanStack Query.
declare function useQuery<T>(options: { queryFn: () => T | Promise<T> }): { data: T | undefined };
const { data: oneGame } = useQuery({ queryFn: () => igdb.games.select("name").first() });
expectType<Equal<typeof oneGame, { id: number; name?: string } | null | undefined>>();
const { data: someGames } = useQuery({ queryFn: () => igdb.games.select("name").findByIds([1]) });
expectType<Equal<typeof someGames, { id: number; name?: string }[] | undefined>>();
const promises: Promise<{ id: number; name?: string }[]>[] = [
  igdb.games.select("name"),
  igdb.defineView("games", { select: ["name"], with: { characters: igdb.characters.select("name") } }),
];
const howMany: Promise<number> = igdb.games.count();
igdb.genres.select("name").cache();
igdb.games.match("Doom");
void [promises, howMany];

// batch() keeps each result's type under its key.
const batched = await igdb.batch({
  top: igdb.games.select("name", "cover.image_id").limit(5),
  total: igdb.games.count(),
  ps5: igdb.platforms.select("name").findById(167),
});
expectType<
  Equal<
    typeof batched,
    {
      top: { id: number; name?: string; cover?: { id: number; image_id?: string } }[];
      total: number;
      ps5: { id: number; name?: string } | null;
    }
  >
>();

// batch() also takes tasks, which the methods that take several requests return, and views.
const mixed = await igdb.batch({
  byIds: igdb.games.select("name").findByIds([1, 2]),
  top: igdb.games.select("name").popular(PopularityType.IGDBPlaying),
  dates: igdb.release_dates.select("date").findByGames([1942]),
  hits: igdb.searchAll("zelda", { kinds: ["platform"] }),
});
expectType<Equal<typeof mixed.byIds, { id: number; name?: string }[]>>();
expectType<Equal<typeof mixed.top, { game: { id: number; name?: string }; value: number }[]>>();
expectType<Equal<typeof mixed.dates, Map<number, { id: number; date?: number }[]>>>();
expectType<Equal<(typeof mixed.hits)[number]["kind"], "platform">>();
// @ts-expect-error a promise has already started: batch() takes what it starts itself
igdb.batch({ started: Promise.resolve(1) });

// A task is lazy and typed as a promise of its result.
const task = igdb.games.select("name").findByIds([1]);
expectType<Equal<typeof task, Task<{ id: number; name?: string }[]>>>();
expectType<typeof task extends Promise<{ id: number; name?: string }[]> ? true : false>();
expectType<Equal<Awaited<ReturnType<typeof task.execute>>, { id: number; name?: string }[]>>();
expectType<Equal<ReturnType<typeof igdb.games.releases>, Task<ReleaseCalendarEntry<{ id: number }>[]>>>();
// Request options go to execute(), not to the method.
// @ts-expect-error options as the last argument
igdb.games.findByIds([1], { signal: AbortSignal.timeout(1000) });
// @ts-expect-error options among the method's options
igdb.games.popular(PopularityType.IGDBPlaying, { priority: "background" });
igdb.games.popular(PopularityType.IGDBPlaying).execute({ priority: "background" });

// popular() keeps the selection and adds the score; only on games.
const popular = await igdb.games.select("name").popular(PopularityType.IGDBPlaying);
expectType<Equal<typeof popular, { game: { id: number; name?: string }; value: number }[]>>();
// @ts-expect-error only on games
igdb.platforms.popular(PopularityType.IGDBPlaying);
// The query's limit and offset page the ranking.
igdb.games.limit(20).offset(20).popular(PopularityType.IGDBPlaying);

// weightedPopular() keeps the selection, adds the score and each type's value (null: no row).
const weighted = await igdb.games
  .select("name")
  .weightedPopular({ [PopularityType.IGDBWantToPlay]: 0.6, [PopularityType.IGDBPlaying]: 0.4 });
expectType<
  Equal<
    typeof weighted,
    { game: { id: number; name?: string }; score: number; values: Record<number, number | null> }[]
  >
>();
// @ts-expect-error only on games
igdb.platforms.weightedPopular({ [PopularityType.IGDBPlaying]: 1 });

// popularitySnapshot() yields rows ready to store.
for await (const rows of igdb.popularitySnapshot({ types: [PopularityType.IGDBVisits], limit: 100 })) {
  expectType<
    Equal<
      (typeof rows)[number],
      {
        game_id: number;
        popularity_type: number;
        value: number;
        rank: number;
        calculated_at: number | null;
        external_popularity_source: number | null;
      }
    >
  >();
}

// releases() keeps the selection of the games and types each release.
const calendar = await igdb.games.select("name", "cover.image_id").releases({
  from: "2026-10-01",
  to: new Date("2026-11-01"),
  statuses: [ReleaseDateStatus.FullRelease, null],
});
expectType<
  Equal<
    (typeof calendar)[number]["game"],
    { id: number; name?: string; cover?: { id: number; image_id?: string } }
  >
>();
expectType<
  Equal<(typeof calendar)[number]["release"]["precision"], "day" | "month" | "quarter" | "year" | "tbd">
>();
expectType<Equal<(typeof calendar)[number]["release"]["start"], Date | null>>();
expectType<Equal<(typeof calendar)[number]["release"]["status"], number | null>>();
expectType<Equal<(typeof calendar)[number]["release"]["month"], number | null>>();
igdb.games.releases({ from: 1_790_000_000, to: "2026-11-01", platforms: 6, regions: 1, statuses: 6 });
// @ts-expect-error not a precision
igdb.games.releases({ from: "2026-10-01", to: "2026-11-01", precision: ["week"] });
// @ts-expect-error a window is required
igdb.games.releases({ from: "2026-10-01" });
// @ts-expect-error only on games
igdb.platforms.releases({ from: "2026-10-01", to: "2026-11-01" });

// findByExternalIds() maps store ids to games with the selection; only on games.
const bySteamId = await igdb.games.select("name").findByExternalIds(ExternalGameSource.Steam, ["292030"]);
expectType<Equal<typeof bySteamId, Map<string, { id: number; name?: string }>>>();
// @ts-expect-error only on games
igdb.platforms.findByExternalIds(ExternalGameSource.Steam, ["1"]);

// findByGames() groups rows of endpoints that point to games, by game id.
const ttbByGame = await igdb.game_time_to_beats.select("normally").findByGames([1942]);
expectType<Equal<typeof ttbByGame, Map<number, { id: number; normally?: number }[]>>>();
const charactersByGame = await igdb.characters.select("name", "mug_shot.image_id").findByGames([1942]);
expectType<
  Equal<
    typeof charactersByGame,
    Map<number, { id: number; name?: string; mug_shot?: { id: number; image_id?: string } }[]>
  >
>();
igdb.release_dates.findByGames([1]);
igdb.collections.findByGames([1]);
// @ts-expect-error genres do not point to games
igdb.genres.findByGames([1]);
// @ts-expect-error the search endpoint needs a search term
igdb.search.findByGames([1]);
// @ts-expect-error byGame() was renamed findByGames()
igdb.game_time_to_beats.byGame([1942]);
// @ts-expect-error genres do not point to games
igdb.genres.byGame([1]);
expectType<
  Equal<
    Extract<GameLinkedEndpoint, "events" | "popularity_primitives" | "games">,
    "events" | "popularity_primitives"
  >
>();

// Selections are named, reusable and typed.
const gameCard = defineSelection("games", "name", "cover.image_id");
type GameCard = ResultOf<typeof gameCard>;
expectType<Equal<GameCard, { id: number; name?: string; cover?: { id: number; image_id?: string } }>>();
const withCard = igdb.games.select(...gameCard, "summary");
expectType<Equal<ResultOf<typeof withCard>, Prettify<GameCard & { summary?: string }>>>();
expectType<Equal<ResultOf<ReturnType<typeof withCard.first>>, ResultOf<typeof withCard>>>();
// @ts-expect-error unknown field
defineSelection("games", "nom");

// Views attach linked rows to games under their keys.
const gamePage = igdb.defineView("games", {
  select: [...gameCard, "summary"],
  with: {
    timeToBeat: igdb.game_time_to_beats.select("normally"),
    characters: igdb.characters.select("name"),
  },
});
type GamePage = {
  id: number;
  name?: string;
  cover?: { id: number; image_id?: string };
  summary?: string;
  timeToBeat: { id: number; normally?: number }[];
  characters: { id: number; name?: string }[];
};
expectType<Equal<Awaited<ReturnType<typeof gamePage.findById>>, GamePage | null>>();
expectType<Equal<Awaited<ReturnType<typeof gamePage.findByIds>>, GamePage[]>>();
expectType<Equal<Awaited<ReturnType<ReturnType<typeof gamePage.where>["limit"]>>, GamePage[]>>();
expectType<Equal<ResultOf<typeof gamePage>, GamePage>>();
for await (const game of gamePage.where((g) => g.rating.gte(90)).iterate({ pageSize: 100 }))
  expectType<Equal<typeof game, GamePage>>();
gamePage.where((g) => g.rating.gte(90)).sort("rating", "desc");
gamePage.search("zelda");
gamePage.where((g) => g.developedBy("Nintendo"));
const pageCount = await gamePage.where((g) => g.rating.gte(90)).count();
expectType<Equal<typeof pageCount, number>>();
const pageWithCount = await gamePage.limit(20).withCount();
expectType<Equal<typeof pageWithCount, Counted<GamePage>>>();
expectType<Equal<ReturnType<typeof gamePage.first>, Task<GamePage | null>>>();
const pageOrNull = await gamePage.limit(5).catch(() => null);
expectType<Equal<typeof pageOrNull, GamePage[] | null>>();
const viewBatch = await igdb.batch({ one: gamePage.findById(1942), list: gamePage.limit(2) });
expectType<Equal<typeof viewBatch, { one: GamePage | null; list: GamePage[] }>>();
// @ts-expect-error unknown field in a view's select
igdb.defineView("games", { select: ["nom"] });
// @ts-expect-error a key that hides a game field
igdb.defineView("games", { with: { name: igdb.characters.select("name") } });

// expand() swaps ids for the target's rows, keeping arrays and optionality.
const listed = await igdb.games.select("name", "platforms", "cover").limit(5);
const expanded = await igdb.expand(listed, "platforms", igdb.platforms.select("name"));
expectType<
  Equal<
    typeof expanded,
    { id: number; name?: string; platforms?: { id: number; name?: string }[]; cover?: number }[]
  >
>();
const withCover = await igdb.expand(listed, "cover", igdb.covers.select("image_id"));
expectType<Equal<(typeof withCover)[number]["cover"], { id: number; image_id?: string } | undefined>>();
// @ts-expect-error name holds no ids
igdb.expand(listed, "name", igdb.platforms);
// The target of expand() can be any endpoint's query, games included.
const events = await igdb.events.select("name", "games").limit(1);
const eventGames = await igdb.expand(events, "games", igdb.games.select("name"));
expectType<Equal<(typeof eventGames)[number]["games"], { id: number; name?: string }[] | undefined>>();
const expandTask = igdb.expand(listed, "platforms", igdb.platforms);
expectType<
  Equal<
    typeof expandTask,
    Task<{ id: number; name?: string; platforms?: { id: number }[]; cover?: number }[]>
  >
>();

// Webhook deliveries narrow by endpoint and operation.
import { webhookHandler } from "../../src/webhooks";

webhookHandler<"games" | "platforms">({
  secret: "s",
  onEvent: (event) => {
    if (event.endpoint === "games" && event.operation !== "delete") {
      expectType<Equal<typeof event.data.name, string | undefined>>();
      expectType<Equal<typeof event.data.cover, number | undefined>>();
    }
    if (event.operation === "delete") expectType<Equal<typeof event.data, { id: number }>>();
    // @ts-expect-error not subscribed to this endpoint
    if (event.endpoint === "genres") return;
  },
});

// A router types each handler by its endpoint and operation.
import { webhookRouter } from "../../src/webhooks";

const router = webhookRouter({ secret: "s" })
  .on("games", ["create", "update"], (game, event) => {
    expectType<Equal<typeof game.name, string | undefined>>();
    expectType<Equal<typeof event.operation, "create" | "update">>();
    expectType<Equal<typeof event.endpoint, "games">>();
  })
  .on("games", "update", (game, event) => {
    expectType<Equal<typeof event.operation, "update">>();
    expectType<Equal<typeof event.data, typeof game>>();
  })
  .on("games", "create", (_game, event) => expectType<Equal<typeof event.operation, "create">>())
  .on("games", ["create", "delete"], (_data, event) => {
    if (event.operation === "delete") expectType<Equal<typeof event.data, { id: number }>>();
    else expectType<Equal<typeof event.data.name, string | undefined>>();
  })
  .on("platforms", "delete", (data) => expectType<Equal<typeof data, { id: number }>>())
  // A handler may return a database client's promise.
  .on("games", "update", async () => 1);
// @ts-expect-error a delete gives only the id
router.on("games", "delete", (data) => data.name);
// @ts-expect-error unknown endpoint
router.on("gamez", "update", () => {});
// @ts-expect-error unknown operation
router.on("games", "upsert", () => {});
igdb.webhooks.ensure({ url: "https://x.test", secret: "s", routes: router.routes });

// A proxy client takes no credentials; a direct client needs a client id.
const viaProxy = createIGDB({ proxyUrl: "/api/igdb" });
expectType<Equal<typeof viaProxy, typeof igdb>>();
// @ts-expect-error credentials stay on the server
createIGDB({ proxyUrl: "/api/igdb", clientSecret: "s" });
// @ts-expect-error a client id is required without a proxy
createIGDB({ clientSecret: "s" });
// Any function called like fetch: Bun's own has preconnect() besides, which a wrapper lacks.
createIGDB({ clientId: "x", clientSecret: "y", fetch });
createIGDB({ clientId: "x", clientSecret: "y", fetch: async (url: string) => new Response(url) });
createIGDB({
  clientId: "x",
  clientSecret: "y",
  fetch: (input, init) => fetch(input instanceof URL ? input.href : input, init),
});
// @ts-expect-error it answers with a Response
createIGDB({ clientId: "x", clientSecret: "y", fetch: async () => "text" });

import { igdbProxy } from "../../src/proxy";

igdbProxy({ igdb, endpoints: ["games", "covers"] });
// @ts-expect-error unknown endpoint
igdbProxy({ igdb, endpoints: ["gamez"] });
// Behind a proxy that refuses multiqueries, the client sends every query alone.
igdbProxy({ igdb, multiquery: false });
createIGDB({ proxyUrl: "/api/igdb", multiquery: false });
// @ts-expect-error a boolean
createIGDB({ proxyUrl: "/api/igdb", multiquery: "off" });

// igdb-kit/game: helpers require the fields they read and accept any richer selection.
import {
  type AlternativeNameKind,
  ageRating,
  alternativeTitles,
  companies,
  type DuplicateCandidate,
  duplicateCandidates,
  duplicateFields,
  eventTime,
  type FormatReleaseDateInput,
  formatPlaytime,
  formatReleaseDate,
  languages,
  localizedCover,
  localizedName,
  multiplayer,
  type Playtimes,
  parentGame,
  parseStoreUrl,
  playtimes,
  regionalReleases,
  releaseDate,
  releasesByPlatform,
  type resolveLocale,
  type Store,
  type StoreId,
  type StoreUrlId,
  storeLinks,
  type storeOf,
  supportsLanguage,
  timeToBeat,
} from "../../src/game";

const page = await igdb.games
  .select(
    "name",
    "cover.image_id",
    "release_dates.*",
    "involved_companies.company.name",
    "involved_companies.developer",
    "involved_companies.publisher",
    "involved_companies.porting",
    "involved_companies.supporting",
    "websites.url",
    "websites.trusted",
    "age_ratings.organization",
    "age_ratings.rating_category.rating",
    "age_ratings.rating_content_descriptions.description",
    "language_supports.language.locale",
    "language_supports.language_support_type",
    "multiplayer_modes.*",
    "game_type",
    "parent_game.name",
    "version_parent",
  )
  .findByIdOrThrow(1942);
const release = releaseDate(page, { region: 1 });
if (release) {
  expectType<Equal<typeof release.row.human, string | undefined>>();
  expectType<Equal<typeof release.status, number | null>>();
  expectType<Equal<typeof release.start, Date | null>>();
  // A calendar release and releaseDate() share their fields.
  expectType<
    Equal<Omit<CalendarRelease, "id">, Omit<typeof release, "match" | "row" | "date" | "statusId">>
  >();
}
releaseDate(page, { locale: "fr-FR", statuses: [ReleaseDateStatus.FullRelease, null] });
releaseDate(page, { statuses: ReleaseDateStatus.FullRelease });
releaseDate(page, { statuses: "all" });
releasesByPlatform(page, { statuses: "all" });
regionalReleases(page, { statuses: "all" });
// @ts-expect-error not a status
releaseDate(page, { statuses: ["released"] });
// @ts-expect-error "all" stands for the whole list, not for one status
releaseDate(page, { statuses: [ReleaseDateStatus.FullRelease, "all"] });
expectType<Equal<ReturnType<typeof storeOf>, Store | null>>();
const storeUrl = parseStoreUrl("store.steampowered.com/app/292030");
expectType<Equal<typeof storeUrl, StoreUrlId | null>>();
if (storeUrl?.store === "igdb") expectType<Equal<typeof storeUrl.kind, "slug">>();
else if (storeUrl) expectType<Equal<typeof storeUrl, StoreId>>();
expectType<Equal<StoreId["kind"], "app" | "product" | "concept" | "xbox360_product" | "slug" | "id">>();
expectType<Equal<ReturnType<typeof companies<typeof page>>["developers"], { id: number; name?: string }[]>>();
storeLinks(page);
ageRating(page, 2);
const language = languages(page)[0];
if (language) expectType<Equal<typeof language.language, { id: number; locale?: string }>>();
expectType<Equal<ReturnType<typeof multiplayer<typeof page>>, ReturnType<typeof multiplayer>>>();
const parent = parentGame(page);
if (parent) expectType<Equal<typeof parent.game, number | { id: number; name?: string }>>();
localizedName(page, "ja-JP");

const datesOnly = await igdb.games.select("release_dates.date", "release_dates.human").findByIdOrThrow(1);
// @ts-expect-error release_dates.status, .platform... are not selected
releaseDate(datesOnly);
const dateIds = await igdb.games.select("release_dates").findByIdOrThrow(1);
// @ts-expect-error release_dates are ids, not expanded
releaseDate(dateIds);
// @ts-expect-error involved_companies is not selected
companies(datesOnly);
// @ts-expect-error neither websites nor external_games is selected
storeLinks(datesOnly);
const websitesOnly = await igdb.games.select("websites.url").findByIdOrThrow(1);
// @ts-expect-error websites.trusted is not selected
storeLinks(websitesOnly);
const descriptorIds = await igdb.games
  .select(
    "age_ratings.organization",
    "age_ratings.rating_category",
    "age_ratings.rating_content_descriptions",
  )
  .findByIdOrThrow(1);
// @ts-expect-error descriptors are read as text: select rating_content_descriptions.description
ageRating(descriptorIds, 2);
// @ts-expect-error alternative_names is selected without its comment
localizedName(await igdb.games.select("name", "alternative_names.name").findByIdOrThrow(1), "ja");
// @ts-expect-error multiplayer_modes is not expanded
multiplayer(await igdb.games.select("multiplayer_modes").findByIdOrThrow(1));
const modesOnly = await igdb.games.select("multiplayer_modes.*").findByIdOrThrow(1);
multiplayer(modesOnly)[0]?.onlineMax;
// @ts-expect-error a platform is asked for, and platforms is not selected
multiplayer(modesOnly, 6);

const localized = await igdb.games
  .select(
    "name",
    "cover.image_id",
    "cover.width",
    "game_localizations.region",
    "game_localizations.cover.image_id",
    "alternative_names.name",
    "alternative_names.comment",
    "alternative_names.game",
  )
  .findByIdOrThrow(1942);
expectType<Equal<ReturnType<typeof localizedCover>, import("../../src/game").LocalizedCover | null>>();
localizedCover(localized, "ja-JP");
const noRegionalCovers = await igdb.games
  .select("cover.image_id", "game_localizations.region")
  .findByIdOrThrow(1);
// @ts-expect-error the localizations' covers are not selected
localizedCover(noRegionalCovers, "ja");
const title = alternativeTitles(localized)[0];
if (title) {
  expectType<Equal<typeof title.row, { id: number; name?: string; comment?: string; game?: number }>>();
  expectType<Equal<typeof title.kind, AlternativeNameKind>>();
  expectType<Equal<typeof title.locale, string | null>>();
  expectType<Equal<typeof title.inScript, boolean | null>>();
}
// Rows of a local copy, read without a query.
alternativeTitles({ alternative_names: [{ name: "Vedmak 3", comment: "Russian title" }] })[0]
  ?.locale satisfies string | null | undefined;
// @ts-expect-error alternative_names.comment is not selected
alternativeTitles(await igdb.games.select("alternative_names.name").findByIdOrThrow(1));
expectType<Equal<ReturnType<typeof resolveLocale>["languages"], number[]>>();

// Localized display.
if (release) formatReleaseDate(release, { locale: "fr-FR", dateStyle: "long" });
const entry = calendar[0];
if (entry) formatReleaseDate(entry.release, { locale: "fr-FR" });
// A date stored with its precision: year and quarter are read from it.
formatReleaseDate({ date: "2026-10-01", precision: "quarter" }, { locale: "fr-FR" });
formatReleaseDate({ date: 1_798_675_200, precision: "year" }, { locale: "fr-FR" });
formatReleaseDate({ precision: "quarter", start: "2026-10-01", quarter: null }, { locale: "fr-FR" });
// A row's `date`, which IGDB leaves out on TBD rows.
if (release) {
  const stored: FormatReleaseDateInput = { date: release.row.date, precision: release.precision };
  formatReleaseDate(stored, { locale: "fr-FR" });
}
// @ts-expect-error not a precision
formatReleaseDate({ date: "2026-10-01", precision: "soon" }, { locale: "fr-FR" });
// @ts-expect-error no date
formatReleaseDate({ precision: "day" }, { locale: "fr-FR" });
regionalReleases(page, { platform: 6 })[0]?.row.human;
languages(page, { locale: "fr-FR" });
supportsLanguage(page, "fr-FR").audio satisfies boolean | null;
ageRating(page, { locale: "de-DE" });
storeLinks(page, { locale: "fr-FR", stores: ["playstation"] });
const event = await igdb.events.select("name", "start_time", "time_zone").findByIdOrThrow(1);
eventTime(event, { locale: "fr-FR", timeZone: "Europe/Paris" }).text satisfies string | null;
// @ts-expect-error time_zone is not selected
eventTime(await igdb.events.select("start_time").findByIdOrThrow(1), { locale: "fr" });

const ttb = await igdb.game_time_to_beats.select("hastily", "normally", "completely", "count").first();
timeToBeat(ttb);
timeToBeat(ttb, { prefer: ["hastily"] });
// @ts-expect-error not a kind
timeToBeat(ttb, { prefer: ["quickly"] });
// @ts-expect-error count is not selected
timeToBeat(await igdb.game_time_to_beats.select("hastily", "normally", "completely").first());
expectType<Equal<ReturnType<typeof playtimes>, Playtimes | null>>();
playtimes(ttb)?.completely satisfies number | null | undefined;
// @ts-expect-error completely is not selected
playtimes(await igdb.game_time_to_beats.select("hastily", "normally", "count").first());
// formatPlaytime() returns null for 0, a negative number or NaN, whatever the type of its input.
const playtimeText = formatPlaytime(254778);
expectType<Equal<typeof playtimeText, string | null>>();
// @ts-expect-error a number can be 0, which formats to null
formatPlaytime(0) satisfies string;
formatPlaytime(timeToBeat(ttb)?.seconds, { locale: "fr-FR" }) satisfies string | null;

// artworkType() reads image_type and artwork_type, ids or expanded.
const artworks = await igdb.artworks
  .select("image_id", "image_type", "artwork_type.name")
  .where((a) => a.game.eq(1942));
expectType<Equal<ReturnType<typeof artworkType>, number | null>>();
for (const artwork of artworks) artworkType(artwork);
// @ts-expect-error artwork_type is not selected
artworkType(await igdb.artworks.select("image_type").findByIdOrThrow(1));

// Grouping helpers.
import {
  bestImage,
  externalId,
  externalIds,
  franchisesOf,
  type GameKind,
  type GameKindFields,
  type GameRating,
  gameKind,
  gameKindFields,
  groupByParent,
  type ParentRelation,
  platformVersions,
  ratingFields,
  ratingOf,
  relatedGameFields,
  relatedGames,
  videoLinks,
  type WikipediaLink,
  websiteLinks,
  wikipediaLink,
} from "../../src/game";

const relatedIds = await igdb.games.select("name", ...relatedGameFields()).findByIdOrThrow(1942);
expectType<Equal<ReturnType<typeof relatedGames<typeof relatedIds>>["dlcs"], number[]>>();
const relatedNamed = await igdb.games
  .select(...relatedGameFields("name", "cover.image_id"))
  .findByIdOrThrow(1942);
const related = relatedGames(relatedNamed);
expectType<
  Equal<typeof related.remakes, { id: number; name?: string; cover?: { id: number; image_id?: string } }[]>
>();
if (related.parent) related.parent.game satisfies { id: number; name?: string };
expectType<
  Equal<
    ResultOf<ReturnType<typeof relatedGameFields<"name">>>["ports"],
    { id: number; name?: string }[] | undefined
  >
>();
// @ts-expect-error not a field of games
relatedGameFields("nam");
// @ts-expect-error dlcs, ports... are not selected
relatedGames(page);

const catalog = await igdb.games.select("name", "game_type", "parent_game", "version_parent").limit(10);
const { groups, missingParents } = groupByParent(catalog, { relations: ["edition", "remaster"] });
groups[0]?.members[0]?.game.name satisfies string | undefined;
missingParents satisfies number[];
// @ts-expect-error version_parent is not selected
groupByParent(await igdb.games.select("game_type", "parent_game").limit(1));
// @ts-expect-error not a relation
groupByParent(catalog, { relations: ["sequel"] });

expectType<Equal<ReturnType<typeof gameKind>, GameKind>>();
gameKind(catalog[0] ?? page) satisfies ParentRelation | "main_game" | "bundle";
// @ts-expect-error version_parent is not selected
gameKind(await igdb.games.select("game_type", "parent_game").findByIdOrThrow(1));
expectType<Equal<ReturnType<typeof gameKindFields>[number], GameKindFields>>();
gameKind(await igdb.games.select("name", ...gameKindFields()).findByIdOrThrow(1));

const franchises = franchisesOf(await igdb.games.select("franchise", "franchises.name").findByIdOrThrow(1));
franchises.main satisfies number | { id: number; name?: string } | null;
// @ts-expect-error franchise is not selected
franchisesOf(await igdb.games.select("franchises").findByIdOrThrow(1));

const linked = await igdb.games
  .select(
    "external_games.external_game_source",
    "external_games.uid",
    "websites.type",
    "websites.url",
    "videos.video_id",
    "videos.name",
  )
  .findByIdOrThrow(1942);
externalId(linked, ExternalGameSource.Steam) satisfies string | null;
externalIds(linked)[0]?.url satisfies string | null | undefined;
expectType<Equal<ReturnType<typeof externalIds>[number]["storeId"], StoreId | null>>();
websiteLinks(linked, { kinds: ["official", "social"] });
wikipediaLink(linked, { locale: "fr-FR" }) satisfies WikipediaLink | null;
// duplicateCandidates() needs its core fields, and the others only as selected.
const dupes = await igdb.games.select(...duplicateFields()).execute();
duplicateCandidates(dupes)[0]?.games[0].id satisfies number | undefined;
duplicateCandidates(dupes) satisfies DuplicateCandidate<(typeof dupes)[number]>[];
const core = await igdb.games
  .select("name", "game_type", "version_parent", "parent_game", "first_release_date", "platforms")
  .execute();
duplicateCandidates(core, { minScore: 0.8 });
const noPlatforms = await igdb.games
  .select("name", "game_type", "version_parent", "parent_game", "first_release_date")
  .execute();
// @ts-expect-error platforms is not selected
duplicateCandidates(noPlatforms);
const noDeveloper = await igdb.games
  .select(
    "name",
    "game_type",
    "version_parent",
    "parent_game",
    "first_release_date",
    "platforms",
    "involved_companies.company",
  )
  .execute();
// @ts-expect-error involved_companies.developer is not selected
duplicateCandidates(noDeveloper);
// ratingOf() needs the fields of the sources it tries, only those.
const rated = await igdb.games.select("total_rating", "total_rating_count").findByIdOrThrow(1942);
ratingOf(rated) satisfies GameRating | null;
ratingOf(rated, { minCount: 10 });
// @ts-expect-error the critics' fields are not selected
ratingOf(rated, { prefer: ["critics"] });
// @ts-expect-error total_rating_count is not selected
ratingOf(await igdb.games.select("total_rating").findByIdOrThrow(1));
// @ts-expect-error not a source of prefer
ratingOf(rated, { prefer: ["total"], minCount: { critics: 3 } });
const fullyRated = await igdb.games.select(...ratingFields()).findByIdOrThrow(1942);
ratingOf(fullyRated, { prefer: ["critics", "users", "total"], minCount: { critics: 3 } });
// @ts-expect-error a locale is required
wikipediaLink(linked, {});
// @ts-expect-error websites.url is not selected
wikipediaLink(await igdb.games.select("websites.type").findByIdOrThrow(1), { locale: "fr" });
videoLinks(linked)[0]?.kind satisfies "trailer" | "gameplay" | "teaser" | "intro" | "other" | undefined;
// @ts-expect-error external_games.uid is not selected
externalIds(await igdb.games.select("external_games.external_game_source").findByIdOrThrow(1));
// @ts-expect-error websites.type is not selected
websiteLinks(page);
// @ts-expect-error not a kind
websiteLinks(linked, { kinds: ["blog"] });
// @ts-expect-error videos.name is not selected
videoLinks(await igdb.games.select("videos.video_id").findByIdOrThrow(1));

bestImage(page)?.image_id satisfies string | undefined;
bestImage(
  await igdb.games
    .select("artworks.image_id", "artworks.image_type", "artworks.artwork_type", "screenshots.image_id")
    .findByIdOrThrow(1),
  { prefer: "background" },
);
// @ts-expect-error the artworks' types are not selected
bestImage(await igdb.games.select("cover.image_id", "artworks.image_id").findByIdOrThrow(1));
// @ts-expect-error no image is selected
bestImage(datesOnly);
// @ts-expect-error not a preference
bestImage(page, { prefer: "logo" });
imageSrcSet(page.cover?.image_id, "cover_big") satisfies string | undefined;
imageSrcSet("co1wyy", "cover_big") satisfies string;

const consoles = await igdb.platforms
  .select(
    "name",
    "versions.name",
    "versions.platform_version_release_dates.date",
    "versions.platform_version_release_dates.date_format",
    "versions.platform_version_release_dates.release_region",
  )
  .findByIdOrThrow(48);
const version = platformVersions(consoles, { locale: "ja-JP" })[0];
if (version) {
  version.version.name satisfies string | undefined;
  version.release?.row.date satisfies number | undefined;
}
const versionDates = await igdb.platforms
  .select("versions.platform_version_release_dates.date")
  .findByIdOrThrow(48);
// @ts-expect-error the versions' release regions are not selected
platformVersions(versionDates);

// Field lists: everything a helper reads, to spread into select().
import {
  type AlternativeNameFields,
  ageRatingFields,
  alternativeNameFields,
  bestImageFields,
  type CompanyFields,
  companyFields,
  type EventTimeFields,
  type ExternalGameFields,
  type ExternalIdFields,
  eventTimeFields,
  externalIdFields,
  type FranchiseFields,
  franchiseFields,
  type LanguageFields,
  type LocalizationFields,
  type LocalizedCoverFields,
  languageFields,
  localization,
  localizedCoverFields,
  localizedNameFields,
  type MultiplayerFields,
  multiplayerFields,
  type ParentGameFields,
  type PlatformVersionFields,
  parentGameFields,
  platformVersionFields,
  type ReleaseDateFields,
  releaseDateFields,
  storeLinkFields,
  type TimeToBeatFields,
  timeToBeatFields,
  type VideoLinkFields,
  videoLinkFields,
  type WebsiteFields,
  type WebsiteLinkFields,
  websiteLinkFields,
} from "../../src/game";

// Lists that take fields select ids without them, or the names that igdb-kit has no other way to give.
const companyNames = companyFields();
const languageIds = languageFields();
const parentIds = parentGameFields();
const franchiseNames = franchiseFields();
const versionDateFields = platformVersionFields();
expectType<
  Equal<
    ReturnType<typeof releaseDateFields>[number],
    ReleaseDateFields | "release_dates.human" | "release_dates.y" | "release_dates.m"
  >
>();
expectType<
  Equal<
    (typeof companyNames)[number],
    Exclude<CompanyFields, "involved_companies.company"> | "involved_companies.company.name"
  >
>();
expectType<
  Equal<
    ReturnType<typeof companyFields<"slug">>[number],
    Exclude<CompanyFields, "involved_companies.company"> | "involved_companies.company.slug"
  >
>();
expectType<Equal<ReturnType<typeof storeLinkFields>[number], WebsiteFields | ExternalGameFields>>();
expectType<Equal<ReturnType<typeof externalIdFields>[number], ExternalIdFields | "external_games.url">>();
expectType<Equal<ReturnType<typeof websiteLinkFields>[number], WebsiteLinkFields | "websites.trusted">>();
expectType<Equal<ReturnType<typeof videoLinkFields>[number], VideoLinkFields>>();
expectType<
  Equal<
    ReturnType<typeof ageRatingFields>[number],
    | "age_ratings.organization"
    | "age_ratings.rating_category.rating"
    | "age_ratings.synopsis"
    | "age_ratings.rating_content_descriptions.description"
  >
>();
expectType<
  Equal<ReturnType<typeof localizedNameFields>[number], "name" | LocalizationFields | AlternativeNameFields>
>();
expectType<Equal<ReturnType<typeof localizedCoverFields>[number], LocalizedCoverFields>>();
expectType<Equal<ReturnType<typeof alternativeNameFields>[number], AlternativeNameFields>>();
expectType<Equal<(typeof languageIds)[number], LanguageFields>>();
expectType<Equal<ReturnType<typeof multiplayerFields>[number], MultiplayerFields>>();
expectType<Equal<(typeof parentIds)[number], ParentGameFields | "version_title">>();
expectType<Equal<(typeof franchiseNames)[number], `${FranchiseFields}.name`>>();
expectType<Equal<ReturnType<typeof timeToBeatFields>[number], TimeToBeatFields>>();
expectType<Equal<ReturnType<typeof eventTimeFields>[number], EventTimeFields | "end_time">>();
expectType<
  Equal<
    (typeof versionDateFields)[number],
    PlatformVersionFields | `versions.platform_version_release_dates.${"human" | "y" | "m"}`
  >
>();

// The lists of several helpers go into one select(), and each helper accepts the result.
const shown = await igdb.games
  .select(
    ...localizedNameFields(),
    ...releaseDateFields(),
    ...companyFields(),
    ...storeLinkFields(),
    ...ageRatingFields(),
    ...languageFields("native_name"),
    ...externalIdFields(),
    ...websiteLinkFields(),
    ...videoLinkFields(),
    ...multiplayerFields(),
  )
  .findByIdOrThrow(1942);
localizedName(shown, "ja-JP");
localization(shown, "ja-JP");
releaseDate(shown, { locale: "fr-FR" });
companies(shown).developers[0]?.name satisfies string | undefined;
storeLinks(shown, { locale: "fr-FR" });
ageRating(shown, { locale: "fr-FR" })?.descriptors satisfies string[] | undefined;
languages(shown)[0]?.language.native_name satisfies string | undefined;
supportsLanguage(shown, "fr-FR");
externalIds(shown);
websiteLinks(shown);
videoLinks(shown);
multiplayer(shown);
const groupedFields = await igdb.games
  .select(
    ...parentGameFields("name"),
    ...franchiseFields(),
    ...bestImageFields(),
    ...localizedCoverFields(),
    ...alternativeNameFields(),
  )
  .findByIdOrThrow(1942);
parentGame(groupedFields)?.game satisfies number | { id: number; name?: string } | undefined;
groupByParent([groupedFields]);
gameKind(groupedFields);
franchisesOf(groupedFields).main satisfies { id: number; name?: string } | null;
bestImage(groupedFields, { prefer: "background" });
localizedCover(groupedFields, "ja-JP");
alternativeTitles(groupedFields);
const playtimeRow = await igdb.game_time_to_beats.select(...timeToBeatFields()).first();
timeToBeat(playtimeRow);
playtimes(playtimeRow);
// A helper takes one row: findByGames() and a view's `with` give each game's rows as an array.
const playtimesByGame = await igdb.game_time_to_beats.select(...timeToBeatFields()).findByGames([1942]);
playtimes(playtimesByGame.get(1942)?.[0]);
// @ts-expect-error the rows of a game, not one row
playtimes(playtimesByGame.get(1942));
// @ts-expect-error the rows of a game, not one row
timeToBeat(playtimesByGame.get(1942));
// @ts-expect-error a list of games, not one game
gameKind(await igdb.games.select(...gameKindFields()).limit(5));
// @ts-expect-error a list of games, not one game
releaseDate(await igdb.games.select(...releaseDateFields()).limit(5));
eventTime(await igdb.events.select("name", ...eventTimeFields()).findByIdOrThrow(1), { locale: "fr" });
const versionNames = await igdb.platforms
  .select("name", ...platformVersionFields("name"))
  .findByIdOrThrow(48);
platformVersions(versionNames)[0]?.version.name satisfies string | undefined;
// @ts-expect-error not a field of companies
companyFields("nam");
// A list of fields that may be empty would select ids where the type says objects: name at least one.
const maybeNoFields: "name"[] = [];
// @ts-expect-error a list that may be empty
companyFields(...maybeNoFields);
// @ts-expect-error a list that may be empty
languageFields(...maybeNoFields);
// @ts-expect-error a list that may be empty
parentGameFields(...maybeNoFields);
// @ts-expect-error a list that may be empty
franchiseFields(...maybeNoFields);
// @ts-expect-error a list that may be empty
relatedGameFields(...maybeNoFields);
companyFields(...(["name", "logo.image_id"] as const));
// @ts-expect-error not a field of platform_versions
platformVersionFields("nam");
// @ts-expect-error timeToBeatFields() holds fields of game_time_to_beats, not of games
igdb.games.select(...timeToBeatFields());

// igdb-kit/i18n: tables and ids are checked, rows of any selection are accepted.
import {
  createLabels,
  type LabelDictionary,
  type LabelEntry,
  type LabelIds,
  type Labels,
  type Locale,
} from "../../src/i18n";
import { fr } from "../../src/i18n/fr";

const { label, description, entries } = createLabels([fr]);
expectType<Equal<ReturnType<typeof label>, string | null>>();
// A known id always has a label; any other number or a row may not.
const known = label("genres", Genre.Adventure, "fr");
expectType<Equal<typeof known, string>>();
const unknown = label("genres", 999, "fr");
expectType<Equal<typeof unknown, string | null>>();
const labeled = await igdb.games
  .select("genres.name", "game_type.type", "age_ratings.rating_content_descriptions")
  .findByIdOrThrow(1942);
for (const genre of labeled.genres ?? []) {
  const text = label("genres", genre, "fr");
  expectType<Equal<typeof text, string | null>>();
}
label("game_types", labeled.game_type, "fr");
for (const rating of labeled.age_ratings ?? [])
  for (const descriptor of rating.rating_content_descriptions ?? [])
    label("age_rating_content_descriptions_v2", descriptor, "ja");
const fear = label("age_rating_content_descriptions_v2", AgeRatingContentDescriptionV2.PEGI_Fear, "ja");
expectType<Equal<typeof fear, string>>();
// A table chosen at run time: only the ids every one of its tables has are sure to have a label.
declare const genresOrThemes: "genres" | "themes";
const shared = label(genresOrThemes, 31, "fr"); // Adventure and Drama
expectType<Equal<typeof shared, string>>();
const genreOnly = label(genresOrThemes, Genre.RolePlayingRPG, "fr");
expectType<Equal<typeof genreOnly, string | null>>();
const early = description("release_date_statuses", ReleaseDateStatus.EarlyAccess, "fr");
expectType<Equal<typeof early, string>>();
const themes = entries("themes", "fr");
expectType<Equal<(typeof themes)[number], { id: LabelIds["themes"]; label: string }>>();
themes satisfies { id: number; label: string }[];
// @ts-expect-error not a table with labels
label("platforms", 6, "fr");
// @ts-expect-error genres have no description
description("genres", 12, "fr");
// @ts-expect-error a locale is a string
label("genres", 12, 12);
({ locale: "fr", labels: { genres: { 12: "RPG" } } }) satisfies LabelDictionary;
// named() matches the labels the client is given, through a proxy too.
createIGDB({ clientId: "x", clientSecret: "y", labels: [fr] });
createIGDB({ proxyUrl: "/api/igdb", labels: [fr] });
// @ts-expect-error a list of dictionaries
createIGDB({ proxyUrl: "/api/igdb", labels: fr });
// @ts-expect-error not a genre id
({ locale: "fr", labels: { genres: { 999: "RPG" } } }) satisfies LabelDictionary;
// @ts-expect-error not a descriptor id
({ locale: "fr", labels: { age_rating_content_descriptions_v2: { 98: "Peur" } } }) satisfies LabelDictionary;

// Locales: IGDB's are suggested, any string is accepted (navigator.language, a request header).
expectType<
  Equal<Extract<Locale, "fr-FR" | "pt-BR" | "zh-TW" | "fr" | "ja">, "fr-FR" | "pt-BR" | "zh-TW" | "fr" | "ja">
>();
// Wrapping the labels: their own arguments can be passed back, and a fallback keeps a string.
const labels = createLabels([fr]);
const orDash: Labels = { ...labels, label: (table, row, locale) => labels.label(table, row, locale) ?? "-" };
orDash.label("genres", 999, "fr");
// A list of options can hold other ids once typed as LabelEntry[].
const genreOptions: LabelEntry[] = entries("genres", "fr");
genreOptions.unshift({ id: 0, label: "Tous les genres" });
// @ts-expect-error entries() ids are the table's ids
entries("genres", "fr").unshift({ id: 0, label: "Tous les genres" });
declare const browserLocale: string;
label("genres", Genre.Adventure, browserLocale);
igdb.games.where((g) => g.supportsLanguage(browserLocale));

// Language filter and alternative titles in searchAll().
igdb.games.where((g) => g.supportsLanguage("fr-FR", "audio"));
igdb.games.where((g) => g.supportsLanguage([12, 8]));
// @ts-expect-error not a kind of support
igdb.games.where((g) => g.supportsLanguage(12, "voice"));
// @ts-expect-error a named filter of games only
igdb.platforms.where((p) => p.supportsLanguage(12));
igdb.searchAll("Wiedźmin 3", { alternativeTitles: "auto" });
// @ts-expect-error true, false or "auto"
igdb.searchAll("Wiedźmin 3", { alternativeTitles: "always" });

// Related games by query: findBy() on any link, linkedBy() for views, family(), series(), catalog().
const editionsOf = await igdb.games.select("name").findBy("version_parent", [1942]);
expectType<Equal<typeof editionsOf, Map<number, { id: number; name?: string }[]>>>();
igdb.companies.select("name").findBy("parent", [104]);
igdb.game_time_to_beats.findBy("game_id", [1942]);
// @ts-expect-error name is not a link
igdb.games.findBy("name", [1]);
igdb.defineView("games", {
  select: ["name"],
  with: { editions: igdb.games.select("version_title").linkedBy("version_parent") },
});
igdb.characters.linkedBy("games");
// @ts-expect-error platforms are not games
igdb.games.linkedBy("platforms");
// @ts-expect-error parent points to companies
igdb.companies.linkedBy("parent");

const family = await igdb.games.select("name", "cover.image_id").family(1942);
if (family) {
  family.game.cover?.image_id satisfies string | undefined;
  family.editions[0]?.name satisfies string | undefined;
  family.children[0]?.relation satisfies ParentRelation | undefined;
  family.series[0]?.games[0]?.game.name satisfies string | undefined;
  family.parent?.id satisfies number | undefined;
}
const zeldaGames = await igdb.games.select("name").series(106, { subseries: true, spinoffs: false });
expectType<Equal<(typeof zeldaGames)[number]["game"], { id: number; name?: string }>>();
const fromSoftware = await igdb.games.select("name").catalog(1012, { roles: ["developer"] });
fromSoftware[0]?.roles satisfies CompanyRole[] | undefined;
// @ts-expect-error not a role
igdb.games.catalog(1012, { roles: ["designer"] });
// @ts-expect-error family() is a games method
igdb.platforms.family(6);

// Deletions and the schema as data.
const gone = await igdb.games.removed([1942]);
expectType<Equal<typeof gone, { id: number; reason: string | null; replacement: number | null }[]>>();

// Matching a store title.
const matches = await igdb.games
  .select("name")
  .match({ name: "DARK SOULS III", platforms: ["PS4", 48], year: 2016 });
expectType<
  Equal<
    typeof matches,
    {
      game: { id: number; name?: string };
      score: number;
      title: string;
      matched: "name" | "alternative_name" | "localized_name";
    }[]
  >
>();
// @ts-expect-error match() is a games method
igdb.platforms.match({ name: "PS5" });
// @ts-expect-error name is required
igdb.games.match({ year: 2016 });

import { endpointSchema, type FieldSchema, jsonSchema } from "../../src/schema";

endpointSchema("games").fields satisfies FieldSchema[];
endpointSchema("games").linkedFrom[0]?.endpoint satisfies EndpointName | undefined;
jsonSchema("release_dates") satisfies Record<string, unknown>;
// @ts-expect-error not an endpoint
endpointSchema("game");

// A NetworkError says whether the attempt got no answer within attemptTimeoutMs.
const timedOut = new NetworkError("Request to games timed out after 45000 ms", { timedOut: true });
timedOut.timedOut satisfies boolean;
// @ts-expect-error read-only
timedOut.timedOut = false;
new NetworkError("IGDB server error 502", { status: 502 });
// One of igdb-kit's own pages carries the number of rows or ids its caller halves when it times out.
({ halvable: 500 }) satisfies Partial<QueryRequest>;
// @ts-expect-error a number
({ halvable: true }) satisfies Partial<QueryRequest>;

// Awards: a nomination expands to its award, ceremony and event, as docs/display.md shows.
{
  const game = await igdb.games
    .select(
      "name",
      "award_entries.winner",
      "award_entries.award_category.name",
      "award_entries.award_category.award_ceremony.event.name",
    )
    .findById(24054);
  type Entry = NonNullable<NonNullable<typeof game>["award_entries"]>[number];
  expectType<
    Equal<
      Entry,
      {
        id: number;
        award_category?: {
          id: number;
          award_ceremony?: { id: number; event?: { id: number; name?: string } };
          name?: string;
        };
        winner?: boolean;
      }
    >
  >();
}
