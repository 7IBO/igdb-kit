// A constant of another table is refused where a table's id is asked, and any number still goes: the id
// of a row, or one that IGDB added after this version.
import {
  AgeRatingOrganization,
  and,
  createIGDB,
  type EndpointName,
  type Endpoints,
  ExternalGameSource,
  type ExternalGameSourceId,
  type Game,
  GameStatus,
  GameType,
  Genre,
  type Genre as GenreRow,
  type IdOf,
  Language,
  type LinkedRow,
  type LinkField,
  MAIN_GAME_TYPES,
  type NumberFilter,
  or,
  Platform,
  type PlatformId,
  PlatformType,
  PopularityType,
  type QueryOf,
  Region,
  ReleaseDateRegion,
  ReleaseDateStatus,
  type ReleaseFilter,
  WebsiteType,
  type WhereFields,
} from "../../src";
import {
  ageRating,
  externalId,
  externalIds,
  languageName,
  multiplayer,
  platformVersions,
  regionalReleases,
  releaseDate,
  releaseRegionName,
  releasesByPlatform,
} from "../../src/game";
import { createLabels, type LabelTable } from "../../src/i18n";
import { type Equal, expectType } from "./helpers";

const igdb = createIGDB({ clientId: "id", clientSecret: "secret" });
declare const n: number;
declare const list: number[];
declare const fixed: readonly number[];
declare const set: Set<number>;
// biome-ignore lint/suspicious/noExplicitAny: a value whose type nobody wrote goes where a number does
declare const anything: any;
const ps = [Platform.PlayStation4, Platform.PlayStation5] as const;
const added = [Platform.PlayStation5, 6, 9999, 9998] as const;
enum Mine {
  Switch = 130,
  Witcher = 1942,
}

// A constant is the number of its row, and a value of its own table alone.
const five: 5 = ReleaseDateStatus.Cancelled;
const twelve: number = Language.French;
const main: 0 = GameType.MainGame;
const all: PlatformId[] = Object.values(Platform);
type Drawn = (typeof Platform)[keyof typeof Platform];
const drawn: Drawn[] = [...all, Platform.PlayStation5, 6];
// @ts-expect-error a genre
drawn.push(Genre.Shooter);
const store = (source: ExternalGameSourceId) => source;
store(ExternalGameSource.Steam);
store(n);
// @ts-expect-error a type of website
store(WebsiteType.Steam);
// @ts-expect-error two tables never hold the same constant
if (Region.Europe === ReleaseDateRegion.Europe) store(1);

// Copied into an object, a list or a result, a constant stays itself, and does not become its whole table.
type Console = typeof Platform.PlayStation5 | typeof Platform.XboxSeriesXS;
const onConsole = (options: { platform: Console; region?: number }) => options;
const picked = { platform: Platform.PlayStation5, region: ReleaseDateRegion.Europe };
onConsole(picked);
expectType<Equal<typeof picked.platform, PlatformId.PlayStation5>>();
const consoles = [Platform.PlayStation5, Platform.XboxSeriesXS];
for (const platform of consoles) onConsole({ platform });
const labels: Record<(typeof consoles)[number], string> = {
  [Platform.PlayStation5]: "PS5",
  [Platform.XboxSeriesXS]: "Xbox",
};
const chosen = () => (n > 3 ? Platform.PlayStation5 : Platform.XboxSeriesXS);
onConsole({ platform: chosen() });
class Page {
  readonly platform = Platform.PlayStation5;
}
onConsole(new Page());
const consoleNames = new Map(consoles.map((platform) => [platform, labels[platform]]));
consoleNames.get(Platform.PlayStation5);

// Every usual way of keying by constants.
const names = new Map([
  [Platform.PlayStation4, "PS4"],
  [Platform.PlayStation5, "PS5"],
]);
names.get(n);
const label: Record<ExternalGameSourceId | number, string> = { [ExternalGameSource.Steam]: "Steam" };
const some = { [Platform.PlayStation4]: "PS4", [Platform.PlayStation5]: "PS5" };
expectType<Equal<(typeof some)[typeof Platform.PlayStation5], string>>();
const every = { [GameStatus.Released]: "out" } satisfies Partial<Record<number, string>>;
type Row =
  | { type: typeof Platform.PlayStation4; a: string }
  | { type: typeof Platform.PlayStation5; b: number };
const told = (row: Row) => (row.type === Platform.PlayStation4 ? row.a : row.b);
const region = (id: typeof ReleaseDateRegion.Europe | typeof ReleaseDateRegion.Japan): string => {
  switch (id) {
    case ReleaseDateRegion.Europe:
      return "EU";
    case ReleaseDateRegion.Japan:
      return "JP";
  }
};

igdb.games.where((g) => {
  g.platforms.any(Platform.PlayStation5);
  g.platforms.any(Platform.PlayStation5, 6, 9999, n);
  g.platforms.any(9999, Platform.PlayStation5);
  g.platforms.all(...list);
  g.platforms.none(...fixed, 4, ...ps, ...added, ...set);
  g.platforms.exactly(...Object.values(Platform));
  g.platforms.any(anything);
  g.platforms.any(Number(Mine.Switch));
  g.platforms.id.in(Platform.PlayStation5, n);
  g.game_type.in(...MAIN_GAME_TYPES);
  g.game_type.eq(GameType.MainGame);
  g.game_type.ne(0);
  g.genres.any(n > 3 ? Genre.Shooter : Genre.Puzzle);
  g.id.eq(Mine.Witcher);
  g.id.in(1942, n, ...list);
  g.cover.eq(n);
  g.cover.in(1, 2, anything);
  g.involved_companies.company.eq(70);
  g.rating.eq(90);
  g.release_dates.release_region.eq(ReleaseDateRegion.Europe);
  g.release_dates.status.notIn(ReleaseDateStatus.Cancelled, 6);
  // @ts-expect-error a region of game_localizations, whose Europe is 4
  g.release_dates.release_region.eq(Region.Europe);
  // @ts-expect-error a genre
  g.platforms.any(Platform.PlayStation5, Genre.Shooter);
  // @ts-expect-error a genre, after a number
  g.platforms.any(9999, Genre.Shooter);
  // @ts-expect-error a genre, beside a number that a variable holds
  g.platforms.any(n, Genre.Shooter);
  // @ts-expect-error an enum of one's own, which nothing tells from another table's
  g.platforms.any(Mine.Switch);
  // @ts-expect-error every genre
  g.platforms.none(...Object.values(Genre));
  // @ts-expect-error one or the other
  g.platforms.any(n > 3 ? Platform.PlayStation5 : Genre.Shooter);
  // @ts-expect-error a kind of platform
  g.platforms.id.eq(PlatformType.Console);
  // @ts-expect-error a genre
  g.platforms.all(Platform.PlayStation5, Genre.Shooter);
  // @ts-expect-error a genre
  g.platforms.exactly(Genre.Shooter);
  // @ts-expect-error a genre
  g.platforms.notAll(Genre.Shooter);
  // @ts-expect-error a genre
  g.release_dates.platform.ne(Genre.Shooter);
  // @ts-expect-error a genre
  g.release_dates.platform.in(Platform.PlayStation5, Genre.Shooter);
  // @ts-expect-error a genre
  g.release_dates.platform.notIn(Genre.Shooter);
  // @ts-expect-error a text
  g.platforms.any("PS5");
  // @ts-expect-error may be missing
  g.platforms.any(n > 3 ? n : undefined);

  g.releasedIn({ platforms: Platform.PlayStation5, regions: ReleaseDateRegion.Europe });
  g.releasedIn({ platforms: [Platform.PlayStation5, 6, 9999], regions: [1, 99], statuses: [null, 6, 42] });
  g.releasedIn({ platforms: added, regions: ReleaseDateRegion.Europe, statuses: 77 });
  g.releasedIn({ platforms: list, regions: n, statuses: anything });
  // @ts-expect-error a region of game_localizations
  g.releasedIn({ platforms: [Platform.PlayStation5, 9999], regions: Region.Europe });
  // @ts-expect-error a region of game_localizations, in a list
  g.releasedIn({ platforms: Platform.PlayStation5, regions: [9999, Region.Europe] });
  // @ts-expect-error a region of game_localizations, beside a number that a variable holds
  g.releasedIn({ platforms: n, regions: Region.Europe });
  // @ts-expect-error a genre
  g.releasedIn({ platforms: Genre.Shooter });
  // @ts-expect-error a status of games
  g.releasedIn({ statuses: [null, GameStatus.Cancelled] });
  // @ts-expect-error unknown option
  g.releasedIn({ platfroms: Platform.PlayStation5 });

  g.supportsLanguage("fr", "audio");
  g.supportsLanguage(Language.French);
  g.supportsLanguage([Language.French, 99]);
  // @ts-expect-error a region
  g.supportsLanguage(Region.Japan);
  g.playableTogether({ platforms: Platform.NintendoSwitch, players: 4 });
  g.playableTogether({ platforms: [Platform.NintendoSwitch, 508] });
  // @ts-expect-error a genre
  g.playableTogether({ platforms: [Platform.NintendoSwitch, Genre.Shooter] });
  return g.mainGames();
});
igdb.platforms.where((p) => p.id.in(Platform.PlayStation5, 6)).select("name");
igdb.characters.where((c) => c.akas.any("a", "b"));
// @ts-expect-error a genre
igdb.platforms.where((p) => p.id.eq(Genre.Shooter));

// Filters picked by a variable, and helpers written for any id.
declare const field: "platforms" | "genres" | "themes";
declare const op: "any" | "none" | "exactly";
igdb.games.where((g) => {
  g[field].any(n);
  g[field].any(5);
  g[field][op](...list);
  // @ts-expect-error a genre, on what can be another table
  g[field].any(Genre.Shooter);
  return g[field].none(9999);
});
const byId = <T extends number>(id: T) => igdb.games.where((g) => g.id.eq(id));
const onPlatform = <T extends number>(id: T, ...more: T[]) =>
  igdb.games.where((g) => g.platforms.any(id, ...more).and(g.cover.ne(id), g.release_dates.platform.eq(id)));
const alsoCalled = <T extends string>(name: T) => igdb.characters.where((c) => c.akas.any(name));
const typed = (platform: PlatformId) => igdb.games.where((g) => g.platforms.any(platform));
typed(Platform.PlayStation5);
typed(n);
// @ts-expect-error a genre
typed(Genre.Shooter);
void [byId(1), onPlatform(6, 48), alsoCalled("Geralt")];

// Reads by id.
igdb.platforms.findById(Platform.PlayStation5);
igdb.platforms.findById(9999);
igdb.platforms.findByIds([Platform.PlayStation5, 6, n]);
igdb.platforms.findByIds(list);
igdb.platforms.findByIdOrThrow(n);
igdb.platforms.removed(fixed);
igdb.games.findById(Mine.Witcher);
igdb.games.findBy("platforms", [Platform.PlayStation5, n]);
igdb.games.findBy("version_parent", [1942]);
igdb.popularity_primitives.findBy("game_id", list);
const gamesBy = <F extends LinkField<Game>>(field: F) => igdb.games.findBy(field, list);
expectType<Equal<LinkedRow<Game, "platforms">, Platform>>();
expectType<Equal<LinkedRow<Game, "parent_game">, Game>>();
// @ts-expect-error a genre
igdb.platforms.findById(Genre.Shooter);
// @ts-expect-error a genre
igdb.platforms.findByIdOrThrow(Genre.Shooter);
// @ts-expect-error a genre
igdb.platforms.findByIds([Platform.PlayStation5, Genre.Shooter]);
// @ts-expect-error a genre
igdb.platforms.removed([Genre.Shooter]);
// @ts-expect-error a genre
igdb.games.findBy("platforms", [Genre.Shooter]);
// Every table at once, as in a loop over their names.
declare const table: EndpointName;
declare const rowId: <N extends EndpointName>(name: N) => IdOf<Endpoints[N]>;
igdb[table].select("*").findById(n);
igdb[table].select("*").findByIds([1, 2]);
igdb[table].select("*").removed(list);
igdb.platforms.findById(rowId("platforms"));

// One call for one of several tables, with constants or without.
declare const either: boolean;
declare const several: QueryOf<"genres" | "themes">;
several.where((row) => row.id.eq(5));
(either ? igdb.genres : igdb.platforms).where((row) =>
  or(row.id.in(...list), row.id.eq(n), row.name.eq("a")),
);
(["genres", "themes", "game_modes"] as const).map((name) =>
  igdb[name].select("name").where((row) => and(row.id.notIn(1, n), row.id.ne(5), row.slug.contains("a"))),
);
(either ? igdb.covers : igdb.screenshots).where((row) => row.id.in(...list));
(either ? igdb.release_dates : igdb.external_games).findBy("game", list);
(["covers", "screenshots", "artworks"] as const).map((name) => igdb[name].findBy("game", [1942]));
igdb.platforms.where((p) => {
  p[either ? "id" : "generation"].in(n, 6);
  p[either ? "id" : "platform_family"].ne(1);
  return p[either ? "id" : "platform_family"].eq(n);
});
igdb.games.where((g) => {
  const linked = g[either ? "genres" : "themes"].id;
  linked.ne(5);
  linked.in(...list);
  linked.notIn(5, n);
  return linked.eq(n);
});
// A helper written for a table, on another one and through a relation.
const isIt = (row: WhereFields<GenreRow>) => or(row.id.eq(5), row.name.eq("a"));
igdb.genres.where(isIt);
igdb.themes.where(isIt);
igdb.games.where((g) => isIt(g.genres).or(isIt(g.themes)));
const numbered = (row: { id: NumberFilter }) => row.id.in(...list);
igdb.platforms.where(numbered);
// @ts-expect-error a genre, in a list
igdb.platforms.where((p) => p.id.in(Platform.PlayStation5, Genre.Shooter));
// @ts-expect-error a genre, in a list kept apart
igdb.platforms.where((p) => p.id.notIn(...[Genre.Shooter]));
igdb.platforms.where((p) => p.id.notIn(6, Platform.Wii));
// The values that a filter takes, for a function around it.
type Among = Parameters<WhereFields<Platform>["id"]["in"]>;
expectType<Equal<Among, IdOf<Platform>[]>>();
expectType<Equal<Parameters<WhereFields<Game>["platforms"]["id"]["notIn"]>, IdOf<Platform>[]>>();
const among = (...ids: Among) => igdb.platforms.where((p) => p.id.in(...ids));
// @ts-expect-error a genre
igdb.games.where((g) => g.platforms.id.ne(Genre.Shooter));
// @ts-expect-error a text
igdb.platforms.where((p) => p.id.eq("6"));
// Not caught: beside a value typed `number`, in the filters of an id.
igdb.platforms.where((p) => p.id.in(n, Genre.Shooter));

igdb.games.findByExternalIds(ExternalGameSource.Steam, ["730"]);
igdb.games.findByExternalIds(99, ["730"]);
// @ts-expect-error Steam as a type of website is 13
igdb.games.findByExternalIds(WebsiteType.Steam, ["730"]);
igdb.games.popular(PopularityType.IGDBPlaying);
igdb.games.popular(n, { maxRows: 500 });
// @ts-expect-error a genre
igdb.games.popular(Genre.Shooter);
igdb.games.match({ name: "Doom", platforms: ["PS5", Platform.PlayStation5, 9999] });
igdb.games.match({ name: "Doom", platforms: "PS5" });
igdb.games.match({ name: "Doom", platforms: Platform.PlayStation5, year: 2016 });
// @ts-expect-error a genre
igdb.games.match({ name: "Doom", platforms: Genre.Shooter });
// @ts-expect-error a genre, beside a name
igdb.games.match({ name: "Doom", platforms: ["PS5", Genre.Shooter] });
igdb.games.releases({ from: "2026-01-01", to: "2026-02-01", platforms: ps, regions: [1, 8] });
// @ts-expect-error a region of game_localizations
igdb.games.releases({ from: "2026-01-01", to: "2026-02-01", platforms: ps, regions: [Region.Europe] });
igdb.searchAll("doom", { gameTypes: "all", select: { game: ["name"] } });
igdb.searchAll("doom", { gameTypes: [GameType.MainGame, 42], kinds: ["game"] });
// @ts-expect-error a status
igdb.searchAll("doom", { gameTypes: GameStatus.Released });
igdb.popularitySnapshot({ types: [PopularityType.IGDBPlaying, 99, 98] });
igdb.popularitySnapshot({ types: PopularityType.IGDBPlaying, limit: 3 });
// @ts-expect-error a genre
igdb.popularitySnapshot({ types: [Genre.Shooter] });

// Options kept in a variable, as before.
const kept: ReleaseFilter = { platforms: [Platform.PlayStation5, 9999], regions: ReleaseDateRegion.Europe };
const inferred = { platforms: [Platform.PlayStation5, 9999], statuses: [null, 6] };
igdb.games.where((g) => g.releasedIn(kept).or(g.releasedIn(inferred)));
// @ts-expect-error a genre
const wrong: ReleaseFilter = { platforms: Genre.Shooter };
// Not caught: beside a value typed `number`, TypeScript reads the whole list as numbers.
const hidden: ReleaseFilter = { platforms: [n, Genre.Shooter] };

declare const game: Awaited<ReturnType<typeof read>>;
const read = () =>
  igdb.games
    .select(
      "release_dates.*",
      "age_ratings.organization",
      "age_ratings.rating_category",
      "multiplayer_modes.*",
      "platforms",
      "external_games.external_game_source",
      "external_games.uid",
    )
    .findByIdOrThrow(1942);
releaseDate(game, { region: ReleaseDateRegion.Europe, platform: Platform.PlayStation5, statuses: "all" });
releaseDate(game, { region: n, platform: 9999, statuses: [null, ReleaseDateStatus.EarlyAccess, 77] });
// @ts-expect-error a region of game_localizations
releaseDate(game, { region: Region.Europe });
// @ts-expect-error a region of game_localizations, beside a number that a variable holds
releaseDate(game, { platform: n, region: Region.Europe });
// @ts-expect-error a genre
releaseDate(game, { region: ReleaseDateRegion.Europe, platform: Genre.Shooter });
releasesByPlatform(game, { region: ReleaseDateRegion.Europe });
// @ts-expect-error a region of game_localizations
releasesByPlatform(game, { region: Region.Europe });
regionalReleases(game, { platform: Platform.PlayStation5, statuses: ReleaseDateStatus.FullRelease });
// @ts-expect-error a status of games
regionalReleases(game, { statuses: GameStatus.Released });
ageRating(game, AgeRatingOrganization.PEGI);
ageRating(game, [AgeRatingOrganization.PEGI, 1, 99]);
ageRating(game, { locale: "fr-FR" });
// @ts-expect-error a region
ageRating(game, Region.Europe);
multiplayer(game, Platform.PlayStation5)?.onlineMax;
multiplayer(game)[0]?.onlineMax;
// @ts-expect-error a genre
multiplayer(game, Genre.Shooter);
externalIds(game, ExternalGameSource.Steam);
externalId(game, 1);
// @ts-expect-error a type of website
externalId(game, WebsiteType.Steam);
// @ts-expect-error a type of website
externalIds(game, WebsiteType.Steam);
releaseRegionName(ReleaseDateRegion.Europe, "fr");
releaseRegionName(n, "fr");
// @ts-expect-error a region of game_localizations
releaseRegionName(Region.Europe, "fr");
languageName(Language.French, "fr");
languageName("zh-TW", "fr");
// @ts-expect-error a region
languageName(Region.Japan, "fr");
platformVersions({ versions: [] } as never, { region: ReleaseDateRegion.Japan });
// @ts-expect-error a region of game_localizations
platformVersions({ versions: [] } as never, { region: Region.Japan });

const { label: labelOf, description: descriptionOf } = createLabels();
const known: string = labelOf("release_date_regions", ReleaseDateRegion.Europe, "fr");
const asNumber: string = labelOf("release_date_regions", 1, "fr");
labelOf("release_date_regions", 9999, "fr");
const anyLabel = <T extends LabelTable>(name: T, id: number) => labelOf(name, id, "fr");
const unsure = labelOf("release_date_regions", n, "fr");
expectType<Equal<typeof unsure, string | null>>();
// @ts-expect-error a region of game_localizations
labelOf("release_date_regions", Region.Europe, "fr");
// The table alone said between brackets.
const said: string = labelOf<"release_date_regions">("release_date_regions", ReleaseDateRegion.Europe, "fr");
const unsureSaid = labelOf<"release_date_regions">("release_date_regions", n, "fr");
expectType<Equal<typeof unsureSaid, string | null>>();
const unsureText = descriptionOf<"release_date_statuses">("release_date_statuses", n, "fr");
expectType<Equal<typeof unsureText, string | null>>();

void [five, twelve, main, label, every, told, region, known, asNumber, anyLabel, said, wrong, hidden];
void [among, gamesBy];
