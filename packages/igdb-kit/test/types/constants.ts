// A constant of another table is refused wherever an id is asked, and any number still goes: the id of
// a row, or one that IGDB added after this version.
import {
  AgeRatingOrganization,
  createIGDB,
  ExternalGameSource,
  type ExternalGameSourceId,
  GameStatus,
  GameType,
  Genre,
  Language,
  MAIN_GAME_TYPES,
  Platform,
  type PlatformId,
  PlatformType,
  PopularityType,
  Region,
  ReleaseDateRegion,
  ReleaseDateStatus,
  type ReleaseFilter,
  WebsiteType,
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
import { createLabels } from "../../src/i18n";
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
  g.platforms.any(Mine.Switch, anything);
  g.platforms.id.in(Platform.PlayStation5, n);
  g.game_type.in(...MAIN_GAME_TYPES);
  g.game_type.eq(GameType.MainGame);
  g.game_type.ne(0);
  g.genres.any(n > 3 ? Genre.Shooter : Genre.Puzzle);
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
  // @ts-expect-error covers have no constant
  g.cover.eq(Platform.PlayStation5);
  // @ts-expect-error nor has a rating
  g.rating.eq(Platform.PlayStation5);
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

declare const game: Awaited<ReturnType<typeof read>>;
const read = () =>
  igdb.games
    .select(
      "release_dates.*",
      "age_ratings.organization",
      "age_ratings.rating_category",
      "multiplayer_modes.*",
      "external_games.external_game_source",
      "external_games.uid",
    )
    .findByIdOrThrow(1942);
releaseDate(game, { region: ReleaseDateRegion.Europe, platform: Platform.PlayStation5, statuses: "all" });
releaseDate(game, { region: n, platform: 9999, statuses: [null, ReleaseDateStatus.EarlyAccess, 77] });
// @ts-expect-error a region of game_localizations
releaseDate(game, { region: Region.Europe });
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

const { label: labelOf } = createLabels();
const known: string = labelOf("release_date_regions", ReleaseDateRegion.Europe, "fr");
const unsure = labelOf("release_date_regions", n, "fr");
expectType<Equal<typeof unsure, string | null>>();
// @ts-expect-error a region of game_localizations
labelOf("release_date_regions", Region.Europe, "fr");

void [five, twelve, main, label, every, told, region, known];
