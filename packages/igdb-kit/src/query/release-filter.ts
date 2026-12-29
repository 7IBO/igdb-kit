import { QueryError } from "../core/errors";
import { shown } from "../core/util";
import { type Platform, ReleaseDateRegion, type ReleaseDateStatus } from "../generated/schema";
import type { DateInput } from "./dates";
import type { IdsOf } from "./ids";

/**
 * Which release dates count, in `g.releasedIn()` (games with such a release) and `games.releases()`
 * (the calendar): every option holds for the same release date.
 */
export interface ReleaseFilter {
  /** Only releases on these platforms: `Platform` ids, one or several. */
  platforms?: IdsOf<Platform> | undefined;
  /**
   * Only releases in these regions: `ReleaseDateRegion` ids, one or several. Worldwide releases (three
   * dates out of four) count as releases in every region unless `includeWorldwide` is false.
   */
  regions?: IdsOf<ReleaseDateRegion> | undefined;
  /** With `regions`, also count worldwide releases. @defaultValue `true` */
  includeWorldwide?: boolean | undefined;
  /**
   * Only releases with these statuses: `ReleaseDateStatus` ids, and `null` for the dates without a
   * status, half of them. Default: all but Offline and Cancelled, the dates without a status included.
   */
  statuses?: IdsOf<ReleaseDateStatus, null> | undefined;
  /** Released on or after this date: a `Date`, a `"YYYY-MM-DD"` string or Unix seconds. */
  from?: DateInput | undefined;
  /** Released before this date: a `Date`, a `"YYYY-MM-DD"` string or Unix seconds. */
  to?: DateInput | undefined;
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
    if (filter.includeWorldwide !== false) list.add(ReleaseDateRegion.Worldwide);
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
