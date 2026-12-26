import { DAY_MS } from "../core/util";
import {
  type PlatformId,
  ReleaseDateRegion,
  type ReleaseDateRegionId,
  ReleaseDateStatus,
  type ReleaseDateStatusId,
} from "../generated/schema";
import type { Selection } from "../links/selection";
import type { IdOf, IdsOf } from "../query/ids";
import {
  NOT_RELEASED_STATUSES,
  type ReleaseDetails,
  type ReleasePrecision,
  releaseDetails,
} from "../query/release-period";
import { type Locale, resolveLocale } from "./locale";
import { type ItemOf, idOf, type Ref, type Requires } from "./select";

/**
 * Fields of `release_dates` that {@link releaseDate} reads; `release_dates.human`, `release_dates.y`
 * and `release_dates.m` too when selected.
 */
export type ReleaseDateFields =
  | "release_dates.date"
  | "release_dates.date_format"
  | "release_dates.release_region"
  | "release_dates.platform"
  | "release_dates.status";

/**
 * The fields {@link releaseDate}, {@link releasesByPlatform} and {@link regionalReleases} read, to
 * spread into `select()`, IGDB's English label (`human`) included.
 */
export function releaseDateFields(): Selection<
  "games",
  ReleaseDateFields | "release_dates.human" | "release_dates.y" | "release_dates.m"
> {
  return Object.freeze([
    "release_dates.date",
    "release_dates.date_format",
    "release_dates.release_region",
    "release_dates.platform",
    "release_dates.status",
    "release_dates.human",
    "release_dates.y",
    "release_dates.m",
  ] as const);
}

interface ReleaseDateRow {
  date?: number | undefined;
  date_format?: Ref | undefined;
  human?: string | undefined;
  release_region?: Ref | undefined;
  platform?: Ref | undefined;
  status?: Ref | undefined;
  y?: number | undefined;
  m?: number | undefined;
}

/** A game whose selection lets {@link releaseDate} work. */
export interface ReleaseDatesInput {
  release_dates?: readonly ReleaseDateRow[] | undefined;
}

export type { ReleaseDetails, ReleasePrecision };

// Which statuses make "the" release date of a game, best first. A missing status counts as a full
// release, as it does for IGDB's own `first_release_date`; a status added to IGDB after this version
// ranks with the compatibility releases. Offline and Cancelled dates are left out unless `statuses`
// asks for them, and then rank last.
const statusRanks: Record<number, number> = {
  [ReleaseDateStatus.FullRelease]: 0,
  [ReleaseDateStatus.DigitalCompatibilityRelease]: 1,
  [ReleaseDateStatus.NextGenOptimizationPatchRelease]: 1,
  [ReleaseDateStatus.AdvancedAccess]: 2,
  [ReleaseDateStatus.EarlyAccess]: 2,
  [ReleaseDateStatus.Beta]: 3,
  [ReleaseDateStatus.Alpha]: 3,
  [ReleaseDateStatus.Offline]: 4,
  [ReleaseDateStatus.Cancelled]: 4,
};

/** How the release row was found for the requested region. */
export type ReleaseMatch =
  /** A row of the requested region. */
  | "exact"
  /** A worldwide row, which applies to every region. */
  | "worldwide"
  /** No row for the region nor worldwide: the earliest of another region. */
  | "other_region"
  /** No region was requested: the earliest of any region. */
  | "any_region";

/**
 * The release date to show, with its period worked out: the same fields as a `releases()` calendar
 * release, plus how it was found and the row itself.
 */
export interface GameRelease<R = ReleaseDateRow> extends ReleaseDetails {
  /** How the date answers the region asked for. */
  match: ReleaseMatch;
  /** The `release_dates` row as selected. */
  row: R;
}

export interface ReleaseDateOptions<V extends number = number, W extends number = number> {
  /**
   * `ReleaseDateRegion` id. Rows of that region come first, then worldwide ones, unless the
   * region's date is a later port's.
   */
  region?: IdOf<ReleaseDateRegionId, W> | undefined;
  /**
   * The visitor's locale, such as `"fr-FR"`, when `region` is not given: its country picks the
   * region, as {@link resolveLocale} does. A locale without a country takes its likely one (`"fr"`:
   * France), and a country outside IGDB's regions asks for none.
   */
  locale?: Locale | undefined;
  /** `Platform` id. Only rows of that platform are considered. */
  platform?: IdOf<PlatformId, W> | undefined;
  /**
   * The `ReleaseDateStatus` ids to consider, `null` standing for "no status", or `"all"`. Default:
   * all but Offline and Cancelled, which are not releases. The best status wins: full release or
   * none first, then compatibility releases, early and advanced access, beta and alpha, and offline
   * or cancelled last.
   */
  statuses?: IdsOf<ReleaseDateStatusId, V, W, null> | "all" | undefined;
  /** Use another region when neither the requested one nor worldwide has a row. Default true. */
  fallback?: boolean | undefined;
}

/**
 * The release date to show for a game, with its precision and status.
 *
 * ```ts
 * const game = await igdb.games
 *   .select("name", "release_dates.*")
 *   .findByIdOrThrow(1942);
 * releaseDate(game, { locale: "fr-FR", platform: Platform.NintendoSwitch });
 * // { precision: "day", start, year: 2021, month: 1, day: 28, status: 6, region: 8, match: "worldwide", ... }
 * ```
 *
 * It picks among the game's `release_dates`: the requested region or worldwide, then the best
 * status (a full release before early access), a date before TBD, the region before worldwide, then
 * the earliest. Offline and Cancelled dates are left out unless `statuses` asks for them. Null when
 * no row is left, as for a cancelled game.
 *
 * The region's date gives way to the worldwide one of another platform when it is not the launch:
 * its platform came more than two weeks later everywhere (a port), or it comes more than 90 days
 * later. The Witcher 2, out on PC in May 2011, only has a European date for the Xbox 360, in April
 * 2012. Japan, China, Korea and Asia, where games often launch months later, keep theirs in the
 * second case.
 *
 * Periods are compared by their end, so a precise date wins over the month or year that contains it
 * ("Mar 04, 1991" over "1991"), where IGDB's `first_release_date` takes the period's stored
 * timestamp.
 */
export function releaseDate<G extends object, V extends number = number, W extends number = number>(
  game: G & Requires<G, ReleaseDateFields>,
  options: ReleaseDateOptions<V, W> = {},
): GameRelease<ItemOf<G, "release_dates">> | null {
  const rows: readonly ReleaseDateRow[] = (game as ReleaseDatesInput).release_dates ?? [];
  return pick(rows, options) as GameRelease<ItemOf<G, "release_dates">> | null;
}

/**
 * One release per platform, chosen as {@link releaseDate} does, sorted by date (TBD last). For a
 * "Released on" list: `PC: May 19, 2015 · Switch: Jan 28, 2021`. A platform the game was cancelled
 * on, or that only has offline dates, is left out unless `statuses` asks for them.
 *
 * ```ts
 * const game = await igdb.games
 *   .select(...releaseDateFields())
 *   .findByIdOrThrow(1942);
 * releasesByPlatform(game).map((r) => [r.platform, r.human]);
 * // [[48, "May 19, 2015"], [49, "May 19, 2015"], [6, "May 19, 2015"], [130, "Jan 28, 2021"], …]
 * ```
 */
export function releasesByPlatform<G extends object, V extends number = number, W extends number = number>(
  game: G & Requires<G, ReleaseDateFields>,
  options: Omit<ReleaseDateOptions<V, W>, "platform"> = {},
): GameRelease<ItemOf<G, "release_dates">>[] {
  const rows: readonly ReleaseDateRow[] = (game as ReleaseDatesInput).release_dates ?? [];
  const platforms = new Set<number>();
  for (const row of rows) {
    const platform = idOf(row.platform);
    if (platform !== undefined) platforms.add(platform);
  }
  const releases: GameRelease[] = [];
  for (const platform of platforms) {
    const release = pick(rows, { ...options, platform });
    if (release) releases.push(release);
  }
  releases.sort(byDate);
  return releases as GameRelease<ItemOf<G, "release_dates">>[];
}

/** Earliest first, a period after the dates it contains, TBD last. */
function byDate(a: ReleaseDetails, b: ReleaseDetails): number {
  return endOf(a) - endOf(b) || precisionOrder[a.precision] - precisionOrder[b.precision];
}

/**
 * One release per region, sorted by date.
 *
 * ```ts
 * const game = await igdb.games
 *   .select(...releaseDateFields())
 *   .findByIdOrThrow(7346);
 * const releases = regionalReleases(game, { platform: Platform.NintendoSwitch });
 * releases.map((r) => [r.region, r.human]); // [[8, "Mar 03, 2017"], [10, "Oct 25, 2022"]]
 * ```
 *
 * It is for a game that came out on other dates in other regions, as in "Japan: Jun 24, 2021 ·
 * Worldwide: Sep 17, 2020". Each is chosen as
 * {@link releaseDate} does within its region, worldwide rows being a region of their own. A region
 * with only cancelled or offline dates is left out unless `statuses` asks for them.
 */
export function regionalReleases<G extends object, V extends number = number, W extends number = number>(
  game: G & Requires<G, ReleaseDateFields>,
  options: Pick<ReleaseDateOptions<V, W>, "platform" | "statuses"> = {},
): GameRelease<ItemOf<G, "release_dates">>[] {
  const rows = ((game as ReleaseDatesInput).release_dates ?? []).filter(
    (row) => options.platform === undefined || idOf(row.platform) === options.platform,
  );
  const byRegion = new Map<number | undefined, ReleaseDateRow[]>();
  for (const row of rows) {
    const region = idOf(row.release_region);
    byRegion.set(region, [...(byRegion.get(region) ?? []), row]);
  }
  const releases: GameRelease[] = [];
  for (const [region, regionRows] of byRegion) {
    const release = pick(regionRows, { statuses: options.statuses, region, fallback: false });
    if (release) releases.push(release);
  }
  releases.sort(byDate);
  return releases as GameRelease<ItemOf<G, "release_dates">>[];
}

function pick(rows: readonly ReleaseDateRow[], options: ReleaseDateOptions): GameRelease | null {
  const region =
    options.region ??
    (options.locale === undefined ? undefined : (resolveLocale(options.locale).releaseRegion ?? undefined));
  const released = rows
    .filter((row) => options.platform === undefined || idOf(row.platform) === options.platform)
    .map((row) => rank(row, region))
    .filter((r) => keepsStatus(options.statuses, r.release.status))
    .sort(compare);
  const first = released.find((r) => r.applies || (region !== undefined && options.fallback !== false));
  if (!first) return null;
  const best = (first.exact && launchBefore(first, released)) || first;
  let match: ReleaseMatch = "any_region";
  if (region !== undefined) match = best.exact ? "exact" : best.applies ? "worldwide" : "other_region";
  const { row, release } = best;
  return { ...release, match, row };
}

/** Whether `statuses` takes a row of this status: by default, any but Offline and Cancelled. */
function keepsStatus(statuses: ReleaseDateOptions["statuses"], status: number | null): boolean {
  if (statuses === "all") return true;
  if (statuses === undefined) return status === null || !NOT_RELEASED_STATUSES.includes(status);
  return typeof statuses === "number" ? statuses === status : statuses.includes(status);
}

interface Ranked {
  row: ReleaseDateRow;
  release: ReleaseDetails;
  applies: boolean;
  exact: boolean;
  status: number;
}

function rank(row: ReleaseDateRow, region: number | undefined): Ranked {
  const release = releaseDetails(row);
  const exact = region !== undefined && release.region === region;
  return {
    row,
    release,
    exact,
    applies: region === undefined || exact || release.region === ReleaseDateRegion.Worldwide,
    status: release.status === null ? 0 : (statusRanks[release.status] ?? 1),
  };
}

function compare(a: Ranked, b: Ranked): number {
  return (
    Number(b.applies) - Number(a.applies) ||
    a.status - b.status ||
    Number(b.exact) - Number(a.exact) ||
    endOf(a.release) - endOf(b.release) ||
    precisionOrder[a.release.precision] - precisionOrder[b.release.precision]
  );
}

/** Where a date months after the others is often the launch itself (Grand Theft Auto IV in Japan). */
const lateRegions: readonly (number | null)[] = [
  ReleaseDateRegion.Japan,
  ReleaseDateRegion.China,
  ReleaseDateRegion.Asia,
  ReleaseDateRegion.Korea,
];

/**
 * The worldwide launch on a platform the region has no date for, when the region's own is not its
 * launch: still TBD, a port's, or a second release's.
 */
function launchBefore(own: Ranked, released: readonly Ranked[]): Ranked | undefined {
  const platformOf = (r: Ranked) => idOf(r.row.platform);
  const rows = released.filter((r) => r.status === own.status && r.release.end);
  const regional = rows.filter((r) => r.exact);
  const launch = rows.find((r) => r.applies && !regional.some((o) => platformOf(o) === platformOf(r)));
  if (!launch) return undefined;
  const daysAfter = (r: Ranked) => (endOf(r.release) - endOf(launch.release)) / DAY_MS;
  // The first day, anywhere, of the platforms the region got on its own day: a port's comes later.
  const thatDay = regional.filter((r) => endOf(r.release) === endOf(own.release)).map(platformOf);
  const first = Math.min(...rows.filter((r) => thatDay.includes(platformOf(r))).map(daysAfter));
  // Out well before the worldwide date, that platform had the launch, and that date is a port's.
  const isSecond = first >= -14 && daysAfter(own) > 90 && !lateRegions.includes(own.release.region);
  return first > 14 || isSecond ? launch : undefined;
}

const precisionOrder: Record<ReleasePrecision, number> = { day: 0, month: 1, quarter: 2, year: 3, tbd: 4 };

/** End of the period, so that "2027" sorts after "Q2 2027". TBD sorts last. */
function endOf(release: ReleaseDetails): number {
  return release.end?.getTime() ?? Number.POSITIVE_INFINITY;
}
