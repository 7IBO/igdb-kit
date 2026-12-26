import { QueryError } from "../core/errors";
import { DAY_MS, notAmong, shown } from "../core/util";
import type { PlatformId, ReleaseDateRegionId, ReleaseDateStatusId } from "../generated/schema";
import { type DateInput, dateMillis } from "./dates";
import type { IdsOf } from "./ids";
import type { RowsOfGames } from "./on-game";
import { type ExecuteOptions, tooHeavy } from "./query";
import {
  NOT_RELEASED_STATUSES,
  type ReleaseDetails,
  type ReleasePrecision,
  releaseDetails,
} from "./release-period";

export type { ReleaseDetails, ReleasePrecision };

/** IGDB's maximum `limit`: rows are read this many at a time. */
const PAGE = 500;

/** One row of `release_dates`, with its period worked out. */
export interface CalendarRelease extends ReleaseDetails {
  /** Id of the `release_dates` row. */
  id: number;
}

/** One game of the calendar, with every release of it in the window. */
export interface ReleaseCalendarEntry<R> {
  /** The game as selected. */
  game: R;
  /** The release that places the game in the calendar: the most precise one, then the earliest. */
  release: CalendarRelease;
  /** Every release of the game in the window (platforms, regions, statuses), earliest first. */
  releases: CalendarRelease[];
}

/**
 * Which release dates count, in `g.releasedIn()` (games with such a release) and `games.releases()`
 * (the calendar): every option holds for the same release date.
 */
export interface ReleaseFilter<V extends number = number, W extends number = number> {
  /** Only releases on these platforms: `Platform` ids, one or several. */
  platforms?: IdsOf<PlatformId, V, W> | undefined;
  /**
   * Only releases in these regions: `ReleaseDateRegion` ids, one or several. Worldwide releases (three
   * dates out of four) count as releases in every region unless `includeWorldwide` is false.
   */
  regions?: IdsOf<ReleaseDateRegionId, V, W> | undefined;
  /** With `regions`, also count worldwide releases. Default true. */
  includeWorldwide?: boolean | undefined;
  /**
   * Only releases with these statuses: `ReleaseDateStatus` ids, `null` standing for "no status", which
   * most dates have. Default: every status except Offline and Cancelled, and no status.
   */
  statuses?: IdsOf<ReleaseDateStatusId, V, W, null> | undefined;
  /** Released on or after this date: a `Date`, a `"YYYY-MM-DD"` string or Unix seconds. */
  from?: DateInput | undefined;
  /** Released before this date: a `Date`, a `"YYYY-MM-DD"` string or Unix seconds. */
  to?: DateInput | undefined;
}

export interface ReleasesOptions<V extends number = number, W extends number = number>
  extends ReleaseFilter<V, W> {
  /**
   * Start of the window, inclusive: a `Date`, a `"YYYY-MM-DD"` string or Unix seconds. Release dates
   * are calendar days stored at 00:00 UTC, so the window is in UTC days: `from` is rounded down to its
   * UTC day.
   */
  from: DateInput;
  /** End of the window, exclusive, rounded up to a UTC day: `"2026-11-01"` ends with October 31st. */
  to: DateInput;
  /**
   * Which precisions to include. `tbd` releases have no date, so they are included whatever the
   * window. Default: every precision except `tbd`.
   */
  precision?: readonly ReleasePrecision[] | undefined;
  /**
   * When a release known by its month, quarter or year is in the window: `"within"` (default) when
   * its whole period is (`Q4 2026` in October to December, not in October alone), `"overlap"` when
   * a part of it is (`2026` in every window of 2026).
   */
  match?: "within" | "overlap" | undefined;
  /** Throw instead of reading more than this many release dates. Default 10,000. */
  maxRows?: number | undefined;
}

/** @internal The fields of `release_dates` the calendar reads. */
export const RELEASE_FIELDS = [
  "date",
  "date_format",
  "human",
  "platform",
  "release_region",
  "status",
  "y",
  "m",
  "game",
] as const;

/** @internal */
export interface ReleaseRow {
  id: number;
  date?: number;
  date_format?: number;
  human?: string;
  platform?: number;
  release_region?: number;
  status?: number;
  y?: number;
  m?: number;
  /** Its id, or the game itself when the rows are read with it (`rowsOfGames()`). */
  game?: number | { id: number };
}

/** `date_format` ids of each precision. */
const FORMATS: Record<ReleasePrecision, number[]> = {
  day: [0],
  month: [1],
  quarter: [3, 4, 5, 6],
  year: [2],
  tbd: [7],
};
const ORDER: Record<ReleasePrecision, number> = { day: 0, month: 1, quarter: 2, year: 3, tbd: 4 };
const DEFAULT_PRECISION: readonly ReleasePrecision[] = ["day", "month", "quarter", "year"];
const WORLDWIDE = 8;

/**
 * @internal The calendar of releases in a window, one entry per game. The matching `release_dates`
 * are counted and read with the first page, then the other pages together: with their games while
 * these pages fit in one request, else with their ids, and the games not seen yet are read after.
 */
export async function releaseCalendar<R>(
  /** `release_dates` with `RELEASE_FIELDS` selected and sorted by id. */
  releaseDates: RowsOfGames<ReleaseRow>,
  /** The games these ids name that pass the caller's filter, with its selected fields. */
  findGames: (ids: number[]) => Promise<R[]>,
  options: ReleasesOptions,
  execute: ExecuteOptions,
): Promise<ReleaseCalendarEntry<R>[]> {
  const {
    from,
    to,
    platforms,
    regions,
    includeWorldwide = true,
    statuses,
    precision = DEFAULT_PRECISION,
    match = "within",
    maxRows = 10_000,
  } = options;
  if (!Number.isInteger(maxRows) || maxRows < 1) throw new QueryError("maxRows must be a positive integer");
  const window = { from: utcDay(from, "from", Math.floor), to: utcDay(to, "to", Math.ceil) };
  if (window.to <= window.from) throw new QueryError("releases() needs `to` after `from`");
  const where = calendarWhere(window, {
    platforms,
    regions,
    includeWorldwide,
    statuses,
    precision,
    match,
  });
  const dates = releaseDates.rows.where(where);
  let withGames = releaseDates.withGames?.where(where);
  const readPage = async (index: number) => {
    const page = { limit: PAGE, offset: index * PAGE || undefined };
    if (withGames !== undefined) {
      try {
        return await withGames.with({ ...page, halvable: PAGE }).execute(execute);
      } catch (error) {
        if (!tooHeavy(error)) throw error;
        withGames = undefined;
      }
    }
    return dates.with(page).execute(execute);
  };

  const [total, first] = await Promise.all([dates.count().execute(execute), readPage(0)]);
  if (total > maxRows) {
    throw new QueryError(
      `${total} release dates match, more than maxRows (${maxRows}): narrow the window or raise maxRows`,
    );
  }
  const left = Math.max(0, Math.ceil(total / PAGE) - 1);
  // The first page has just told what a date weighs with its game.
  if (!withGames?.fitsOneRequest(left * PAGE)) withGames = undefined;
  const rest = await Promise.all(Array.from({ length: left }, (_, i) => readPage(i + 1)));

  const byGame = new Map<number, CalendarRelease[]>();
  const games = new Map<number, R>();
  const seen = new Set<number>();
  for (const row of [first, ...rest].flat()) {
    if (seen.has(row.id) || row.game === undefined) continue;
    seen.add(row.id);
    const release = toCalendarRelease(row);
    if (!precision.includes(release.precision) || !inWindow(release, window, match)) continue;
    const id = typeof row.game === "number" ? row.game : row.game.id;
    if (typeof row.game !== "number") games.set(id, row.game as R);
    const releases = byGame.get(id) ?? [];
    releases.push(release);
    byGame.set(id, releases);
  }
  const missing = [...byGame.keys()].filter((id) => !games.has(id));
  const found = missing.length > 0 ? await findGames(missing) : [];
  const entries = [...games.values(), ...found].map((game) => {
    const releases = (byGame.get((game as { id: number }).id) ?? []).sort(byDate);
    const release = [...releases].sort(
      (a, b) => ORDER[a.precision] - ORDER[b.precision] || byDate(a, b),
    )[0] as CalendarRelease;
    return { game, release, releases };
  });
  return entries.sort(
    (a, b) => byDate(a.release, b.release) || (a.game as { id: number }).id - (b.game as { id: number }).id,
  );
}

/** @internal The Apicalypse condition of a calendar: one branch per date range, TBD apart. */
export function calendarWhere(
  window: { from: number; to: number },
  options: Pick<
    ReleasesOptions,
    "platforms" | "regions" | "includeWorldwide" | "statuses" | "precision" | "match"
  >,
): string {
  const { precision = DEFAULT_PRECISION, match = "within" } = options;
  const known = Object.keys(FORMATS);
  const wrong = notAmong(known, precision);
  if (wrong !== undefined)
    throw new QueryError(`precision must be a list of ${known.join(", ")}, got ${wrong}`);
  // An imprecise date lies inside its period: a period within the window has its date in it (the
  // exact test is done on the rows), and widening the window to whole periods finds every overlap.
  const inRange = `date >= ${seconds(window.from)} & date < ${seconds(window.to)}`;
  const lastDay = window.to - DAY_MS;
  const ranges = new Map<string, number[]>(); // date range -> date_format ids
  let tbd = false;
  for (const p of new Set(precision)) {
    const formats = FORMATS[p];
    if (p === "tbd") tbd = true;
    else {
      const range =
        p === "day" || match === "within"
          ? inRange
          : `date >= ${seconds(periodStart(window.from, p))} & date < ${seconds(periodEnd(lastDay, p))}`;
      ranges.set(range, [...(ranges.get(range) ?? []), ...formats]);
    }
  }
  const branches = [...ranges].map(([range, formats]) => `date_format = ${list(formats)} & ${range}`);
  if (tbd) branches.push("date = null");
  const parts = [branches.length === 1 ? (branches[0] as string) : branches.map((b) => `(${b})`).join(" | ")];
  // `!=` keeps the dates without a status, unlike `=`.
  parts.push(...releaseFilterParts(options, "", `status != (${NOT_RELEASED_STATUSES.join(",")})`));
  return parts.length === 1 ? (parts[0] as string) : parts.map((p) => `(${p})`).join(" & ");
}

/**
 * @internal The platform, region and status conditions of a {@link ReleaseFilter}, on the fields of
 * `release_dates` under `prefix`; `defaultStatuses` when it names no status.
 */
export function releaseFilterParts(
  filter: Pick<ReleaseFilter, "platforms" | "regions" | "includeWorldwide" | "statuses">,
  prefix: string,
  defaultStatuses?: string,
): string[] {
  const parts: string[] = [];
  if (filter.platforms !== undefined)
    parts.push(`${prefix}platform = (${ids(asList<number>(filter.platforms), "platforms").join(",")})`);
  if (filter.regions !== undefined) {
    const list = new Set(ids(asList<number>(filter.regions), "regions"));
    if (filter.includeWorldwide !== false) list.add(WORLDWIDE);
    parts.push(`${prefix}release_region = (${[...list].join(",")})`);
  }
  if (filter.statuses === undefined) {
    if (defaultStatuses !== undefined) parts.push(defaultStatuses);
  } else {
    const statuses = asList<number | null>(filter.statuses);
    if (statuses.length === 0) throw new QueryError("statuses must not be empty");
    const known = statuses.filter((s): s is number => s !== null);
    const none = `${prefix}status = null`;
    const listed = known.length > 0 ? `${prefix}status = (${ids(known, "statuses").join(",")})` : "";
    parts.push(statuses.includes(null) ? (listed ? `(${listed} | ${none})` : none) : listed);
  }
  return parts;
}

/** @internal A `release_dates` row with its precision and period. */
export function toCalendarRelease(row: ReleaseRow): CalendarRelease {
  return { id: row.id, ...releaseDetails(row) };
}

function inWindow(
  release: CalendarRelease,
  window: { from: number; to: number },
  match: "within" | "overlap",
): boolean {
  if (release.start === null || release.end === null) return true;
  const start = release.start.getTime();
  const end = release.end.getTime();
  return match === "within"
    ? start >= window.from && end <= window.to
    : start < window.to && end > window.from;
}

/** Earliest first, the more precise first on the same start, TBD last. */
function byDate(a: CalendarRelease, b: CalendarRelease): number {
  const at = a.start?.getTime() ?? Number.POSITIVE_INFINITY;
  const bt = b.start?.getTime() ?? Number.POSITIVE_INFINITY;
  return (at === bt ? 0 : at < bt ? -1 : 1) || ORDER[a.precision] - ORDER[b.precision] || a.id - b.id;
}

function utcDay(value: DateInput, name: string, round: (x: number) => number): number {
  return round(dateMillis(value, `releases() ${name}`) / DAY_MS) * DAY_MS;
}

function periodStart(time: number, unit: "month" | "quarter" | "year"): number {
  const date = new Date(time);
  const month =
    unit === "year"
      ? 0
      : unit === "quarter"
        ? date.getUTCMonth() - (date.getUTCMonth() % 3)
        : date.getUTCMonth();
  return Date.UTC(date.getUTCFullYear(), month, 1);
}

function periodEnd(time: number, unit: "month" | "quarter" | "year"): number {
  const start = new Date(periodStart(time, unit));
  const months = unit === "year" ? 12 : unit === "quarter" ? 3 : 1;
  return Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months, 1);
}

/** `3` or `(3,4,5,6)`. */
function list(values: readonly number[]): string {
  return values.length === 1 ? String(values[0]) : `(${[...values].sort((a, b) => a - b).join(",")})`;
}

function seconds(time: number): number {
  return Math.floor(time / 1000);
}

function asList<T>(value: T | readonly T[]): readonly T[] {
  return Array.isArray(value) ? value : [value as T];
}

function ids(values: readonly number[], name: string): number[] {
  if (values.length === 0) throw new QueryError(`${name} must not be empty`);
  for (const value of values) {
    if (!Number.isSafeInteger(value) || value < 0)
      throw new QueryError(`Invalid id in ${name}: ${shown(value)}`);
  }
  return [...new Set(values)];
}
