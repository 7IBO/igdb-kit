import { unknownField } from "../core/closest";
import { NotFoundError, PayloadTooLargeError, QueryError } from "../core/errors";
import { PageTimeoutError } from "../core/fault";
import type { Priority } from "../core/limiter";
import { chunk, DAY_MS, quoted, shown } from "../core/util";
import {
  type EndpointName,
  type Endpoints,
  type ExternalGameSource,
  endpoints,
  entities,
  type PopularityType,
  type SearchableEndpoint,
} from "../generated/schema";
import type { LabelDictionary } from "../i18n/types";
import {
  findByGames,
  findByLink,
  type GameLinkedEndpoint,
  type GameLinkField,
  isGameLinkField,
  isLinkField,
  type LinkedRow,
  type LinkField,
} from "../links/by-game";
import { type DateInput, dateSeconds } from "./dates";
import { type ExternalRow, gamesByUid } from "./external";
import type { IdOf } from "./ids";
import { idsNamed, namesToIds } from "./lookups";
import { type GameMatch, type MatchInput, matchGames } from "./match";
import { rowsOfGames } from "./on-game";
import {
  gameIds,
  type PopularityRow,
  type PopularityWeights,
  popularGames,
  type RankedGames,
  type WeightedPopular,
  type WeightedPopularOptions,
  weightedPopular,
} from "./popularity";
import {
  type CatalogGame,
  type CatalogOptions,
  companyCatalog,
  type GameFamily,
  gameFamily,
  type MakeQuery,
  type SeriesGame,
  type SeriesOptions,
  seriesGames,
} from "./related";
import {
  RELEASE_FIELDS,
  type ReleaseCalendarEntry,
  type ReleaseRow,
  type ReleasesOptions,
  releaseCalendar,
} from "./releases";
import { type RemovedRow, removedRows } from "./removed";
import { Task } from "./task";
import type { ExcludePath, ExcludeResult, FieldPath, ScalarKeys, SelectResult } from "./types";
import {
  type Condition,
  isCondition,
  type NameLookup,
  throwIfRemoved,
  type WhereRoot,
  whereProxy,
} from "./where";

/** IGDB rejects `limit` above 500 (with a 403). */
export const MAX_LIMIT = 500;
/** IGDB rejects request bodies above 32,000 bytes (413), although its message says 32KB. */
export const MAX_BODY_BYTES = 32_000;
/** The largest number IGDB compares an `id` with. In a list, it accepts any. */
const LARGEST_NUMBER = 2_147_483_647;
/** Bytes of pages `sync()` requests or holds at once, at most, about. */
const SYNC_BYTES_IN_FLIGHT = 64_000_000;
/** Requests `sync()` sends together, at most: as many as one multiquery holds. */
const SYNC_WAVE = 10;

/**
 * @internal A page failed for its size: IGDB refuses its response, above 10 MB (413), or takes too
 * long to build it. The same rows pass in smaller pages.
 */
export function tooHeavy(error: unknown): boolean {
  return error instanceof PayloadTooLargeError || error instanceof PageTimeoutError;
}

/**
 * @internal The request of `limit` rows of this one's answer, after the first `start` of them. The body
 * ends as `toRequest()` writes it: the order, the limit, the offset. Rows are counted in an order: by
 * id when the query has none, but for a search, which has its own.
 */
export function rowsFrom(request: QueryRequest, start: number, limit: number): QueryRequest {
  const [end = "", offset = "0"] = /limit \d+;(?: offset (\d+);)?$/.exec(request.body) ?? [];
  const query = request.body.slice(0, request.body.length - end.length);
  const ordered = request.hasSearch || /(?:^| )sort \w+ (?:asc|desc); $/.test(query);
  const skipped = Number(offset) + start;
  return {
    ...request,
    body: `${query}${ordered ? "" : "sort id asc; "}limit ${limit};${skipped > 0 ? ` offset ${skipped};` : ""}`,
    limit: Math.min(request.limit, limit),
    maxRows: limit,
    ...(request.halvable === undefined ? {} : { halvable: limit }),
  };
}

export interface ExecuteOptions {
  /**
   * Aborting stops waiting, takes the request out of the rate limiter's queue, cancels it and stops
   * its retries, unless an identical query still waits on it; a multiquery goes on while one of its
   * other queries is wanted.
   */
  signal?: AbortSignal | undefined;
  /**
   * `background` requests wait behind `interactive` ones. Default `interactive`, except `sync()`,
   * which reads in the background.
   */
  priority?: Priority | undefined;
  /**
   * Group this query with others sent at the same time into one multiquery. Default: the client's
   * `autoBatch` setting (on). `false` always sends it alone, and so does every query when the
   * client's `multiquery` is false or a proxy refused a multiquery.
   */
  batch?: boolean | undefined;
}

/** What the transport needs to send a query, alone or as one block of a multiquery. */
export interface QueryRequest {
  endpoint: EndpointName;
  /** `games` for a list, `games/count` for a count. */
  path: string;
  body: string;
  kind: "list" | "count";
  /** IGDB returns an empty multiquery when any block uses `search`, so these are sent alone. */
  hasSearch: boolean;
  /** Selected fields, used to estimate the response size. */
  fields: readonly string[];
  /** Expected number of rows (the `limit`, 10 by default; 0 for a count). */
  limit: number;
  /** Most rows the response can hold: the `limit`, 10 by default (0 for a count). */
  maxRows?: number | undefined;
  /** How long to cache the response: set by `cache()`, else the client's `cacheTtlMs`. 0 disables. */
  cacheTtlMs?: number | undefined;
  /** Company names in `body` that the client turns into ids before sending (`developedBy("Nintendo")`). */
  lookups?: readonly NameLookup[] | undefined;
  /**
   * One of igdb-kit's own pages, read again in halves when it takes too long to build: the rows or
   * ids its caller halves, more than 1.
   */
  halvable?: number | undefined;
  /** A page after others of the same query: an error of IGDB's that lasts is not the query's fault. */
  proven?: boolean | undefined;
  /** Rows asked for by their ids: the queries that differ by these ids alone can be sent as one. */
  byIds?: RowsByIds | undefined;
  /**
   * Its `limit` is igdb-kit's own: through a proxy that accepts fewer rows at a time (`maxLimit`),
   * it is read in pages. A `limit` of the caller's is refused, as the proxy means it to be.
   */
  inPages?: boolean | undefined;
}

/** What it takes to ask for rows by id together with those of the queries like this one. */
export interface RowsByIds {
  ids: readonly number[];
  /** What these queries have in common: the endpoint, the fields and the other conditions. */
  like: string;
  /** The same query for other ids. */
  request: (ids: readonly number[]) => QueryRequest;
}

export interface RawResponse {
  data: unknown;
  /** The `x-count` header: total matches of the `where`, regardless of `limit`. */
  total?: number | undefined;
  /** Size of the response body, in bytes. */
  bytes?: number | undefined;
}

/** @internal Implemented by the client. */
export interface QueryRunner {
  run(request: QueryRequest, options?: ExecuteOptions): Promise<RawResponse>;
  /**
   * Rows of this selection in one of igdb-kit's own pages (500 at most, fewer once rows are heavy),
   * what such a page should weigh, from the sizes learned so far, and what a request should at most.
   */
  pageSize?(
    endpoint: EndpointName,
    fields: readonly string[],
  ): { rows: number; bytes: number; maxBytes: number };
  /** Dictionaries whose labels `named()` also matches on reference endpoints. */
  labels?: readonly LabelDictionary[] | undefined;
}

export interface PopularOptions {
  /**
   * Stop after reading this many popularity rows when a `where` leaves most games out. Default
   * 5000; a deeper page reads at least the rows up to it. It does not apply when the `where`
   * matches 10,000 games or fewer: every row the page needs is read, further in the ranking or among
   * the rows of these games.
   */
  maxRows?: number;
  /**
   * When reading stops at `maxRows` with fewer games than the page needs: `"partial"` (default)
   * returns the games found, `"throw"` throws a `QueryError` that says how many it found.
   */
  incomplete?: "partial" | "throw";
}

/** @internal */
export interface QueryState {
  fields: readonly string[];
  exclude?: readonly string[] | undefined;
  where?: string | undefined;
  sort?: { field: string; direction: "asc" | "desc" } | undefined;
  search?: string | undefined;
  limit?: number | undefined;
  offset?: number | undefined;
  cacheTtlMs?: number | undefined;
  /** Rows expected back, when it differs from `limit`; only used to estimate the response size. */
  expectedRows?: number | undefined;
  /** Company names of the `where`, resolved to ids when the query runs. */
  lookups?: readonly NameLookup[] | undefined;
  /** The field pointing to games that views and `findByGames()` group by, from `linkedBy()`. */
  link?: string | undefined;
  /**
   * One of igdb-kit's own pages, read again in halves when it takes too long to build: the rows or
   * ids its caller halves.
   */
  halvable?: number | undefined;
  /** A page after others of the same query, which IGDB can read (see `QueryRequest`). */
  proven?: boolean | undefined;
  /** Its `limit` is igdb-kit's own, as that of a `halvable` page is (see `QueryRequest`). */
  inPages?: boolean | undefined;
}

export interface SyncOptions extends ExecuteOptions {
  /**
   * Pages requested or waiting to be read at once. Default 40, which automatic batching sends as a
   * few multiqueries; fewer when pages are heavy, so that about 64 MB of pages are held.
   */
  concurrency?: number | undefined;
  /** Up to this many matches, pages are read one after another with an id cursor. Default 0. */
  cursorThreshold?: number | undefined;
  /**
   * Reads only the rows with these ids, one id or several, such as the covers of the games that
   * changed: each row once, in id order. The `where`, `since` and `concurrency` still apply,
   * `cursorThreshold` does not.
   */
  ids?: number | readonly number[] | undefined;
}

/**
 * Base of everything that can be awaited or put in a `batch()`. Typed as a promise, so that a query
 * goes where one is expected, such as the `queryFn` of TanStack Query. Each `await` runs it again.
 */
export abstract class Executable<T> implements Promise<T> {
  /** @internal */
  abstract toRequest(): QueryRequest;
  /** @internal */
  abstract parse(response: RawResponse): T;
  /** @internal */
  protected abstract readonly runner: QueryRunner;

  get [Symbol.toStringTag](): string {
    return "Query";
  }

  /**
   * Sends the query, with options for this call alone: a `signal` to cancel it, its `priority`, or
   * `batch: false` to send it by itself. `await` does the same without options.
   *
   * ```ts
   * await igdb.games
   *   .select("name")
   *   .limit(5)
   *   .execute({ signal: AbortSignal.timeout(5_000) });
   * ```
   */
  async execute(options?: ExecuteOptions): Promise<T> {
    return this.parse(await this.runner.run(this.toRequest(), options));
  }

  // biome-ignore lint/suspicious/noThenProperty: queries are awaitable on purpose.
  then<A = T, B = never>(
    onfulfilled?: ((value: T) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    return this.execute().then(onfulfilled, onrejected);
  }

  /** Runs the query, like `await`, and handles its error as `Promise.catch` does. */
  catch<B = never>(onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null): Promise<T | B> {
    return this.execute().catch(onrejected);
  }

  /** Runs the query, like `await`, and calls `onfinally` once it settles, as `Promise.finally` does. */
  finally(onfinally?: (() => void) | null): Promise<T> {
    return this.execute().finally(onfinally);
  }

  /**
   * The Apicalypse body this query sends. Company names (`developedBy("Nintendo")`) show as name
   * filters, which IGDB accepts; the client looks them up and sends their ids instead.
   *
   * ```ts
   * igdb.games
   *   .select("name")
   *   .where((g) => g.rating.gte(90))
   *   .limit(5)
   *   .toApicalypse(); // "fields name; where rating >= 90; limit 5;"
   * ```
   */
  toApicalypse(): string {
    return this.toRequest().body;
  }
}

/** Why what a `where()` function returned is no condition, and what to write. */
function notACondition(got: unknown): string {
  if (got === undefined)
    return 'The function given to where() returned nothing: write "return" before the condition, or leave the braces out';
  if (typeof got === "boolean")
    return `The function given to where() returned ${got}: compare with a filter, g.rating.gt(80) for g.rating > 80`;
  return `The function given to where() returned ${shown(got)}, not a condition: ${Array.isArray(got) ? "join its conditions with and() or or()" : "end with a filter, such as g.rating.gte(80)"}`;
}

/**
 * What to write instead of a text that holds several fields or a query, as Apicalypse says them:
 * "name, rating", "fields name; limit 5;". Nothing for the name of a single field, badly written as it
 * may be: "first release date" is one.
 */
function severalFields(entity: string, text: string, sorts: boolean): string | undefined {
  const wrong = (name: string) => {
    try {
      checkPath(entity, name, false);
      return undefined;
    } catch (error) {
      return (error as Error).message;
    }
  };
  const [head = "", ...rest] = text.split(";");
  const list = head.replace(/^\s*f(ields)?\s+/i, "");
  const isClause = (part: string) => /^\s*(where|w|sort|s|limit|l|offset|o|search|exclude|x)\s/i.test(part);
  // "name;rating" holds fields alone.
  const names = [list, ...rest.filter((part) => !isClause(part))]
    .join(",")
    .split(",")
    .map((name) => name.trim())
    .filter((name) => name !== "")
    .slice(0, 4) // three are shown
    .flatMap((name) => {
      const words = name.split(/\s+/);
      return words.every((word) => wrong(word) === undefined) ? words : name;
    });
  const [first, second] = names;
  if (first === undefined) return undefined;
  const others = rest.some(isClause) ? ", and the rest with where(), sort() or limit()" : "";
  if (second === undefined && list === head && rest.length === 0) return undefined;
  if (sorts) checkPath(entity, first, true); // sort() never advises a field that it refuses
  if (second === undefined)
    return wrong(first) ?? `${quoted(text)} is Apicalypse, not a field: write ${quoted(first)}${others}`;
  if (sorts) return `IGDB sorts on a single field: write ${quoted(first)} instead of ${quoted(text)}`;
  const fields = names.slice(0, 3).map(quoted).join(", ") + (names.length > 3 ? ", …" : "");
  return `${quoted(text)} holds several fields: write each in its own quotes, ${fields}${others}`;
}

/** @internal Checks a field path against the schema; `scalarOnly` for `sort`. */
export function validatePath(entity: string, path: string, scalarOnly: boolean): void {
  if (typeof path !== "string") throw new QueryError(`Expected a field of ${entity}, got ${shown(path)}`);
  const several = /[\s,;]/.test(path) ? severalFields(entity, path, scalarOnly) : undefined;
  if (several !== undefined) throw new QueryError(several);
  checkPath(entity, path, scalarOnly);
}

/** Checks the path of a single field. */
function checkPath(entity: string, path: string, scalarOnly: boolean): void {
  const segments = path.split(".");
  const instead = () =>
    `sort on a field of ${entity} itself, such as "${entities[entity]?.name === 0 ? "name" : "id"}"`;
  if (scalarOnly && segments.length > 1)
    throw new QueryError(`IGDB ignores sort on ${quoted(path)}: ${instead()}`);
  let current = entity;
  segments.forEach((segment, index) => {
    const last = index === segments.length - 1;
    if (segment === "*" && last && !scalarOnly) return;
    const fields = entities[current] ?? {};
    const target = Object.hasOwn(fields, segment) ? fields[segment] : undefined;
    if (target === undefined) {
      throwIfRemoved(current, segment, path);
      const at = segments.slice(0, index + 1).join(".");
      throw new QueryError(unknownField(current, at, Object.keys(fields)));
    }
    if (!last) {
      if (target === 0)
        throw new QueryError(`${quoted(segments.slice(0, index + 1).join("."))} is not a relation`);
      current = target;
    } else if (scalarOnly && target !== 0) {
      throw new QueryError(`Cannot sort on the relation "${path}": ${instead()}`);
    }
  });
}

/**
 * An immutable, typed query on one endpoint. `R` is the shape of each result, derived from `select`.
 * Await it directly to run it, or pass it to `batch()`.
 */
export class Query<N extends EndpointName, R = { id: number }> extends Executable<R[]> {
  /** @internal */
  constructor(
    protected readonly runner: QueryRunner,
    readonly endpoint: N,
    /** @internal */
    readonly state: QueryState = { fields: [] },
  ) {
    super();
  }

  private get entity(): string {
    return endpointEntity(this.endpoint);
  }

  /** @internal A copy with some of the state replaced, unvalidated, of the same class. */
  with(patch: Partial<QueryState>): this {
    const Class = this.constructor as new (runner: QueryRunner, endpoint: N, state: QueryState) => this;
    return new Class(this.runner, this.endpoint, { ...this.state, ...patch });
  }

  /** This query for a lookup by ids: an `offset` would skip the rows asked for, and `sort` is moot. */
  private byIds(): this {
    return this.with({ offset: undefined, sort: undefined });
  }

  /** The request of `findById()`. */
  private oneById(id: number): QueryRequest {
    const query = this.byIds();
    // IGDB refuses a number this large, which no row has, except in a list.
    const value = toId(id) > LARGEST_NUMBER ? `(${id})` : id;
    return {
      ...query.where(`id = ${value}`).limit(1).toRequest(),
      byIds: query.rowsByIds([id]),
    };
  }

  /** The request of a page of `findByIds()`. */
  private pageByIds(ids: readonly number[]): QueryRequest {
    return this.where(`id = (${ids.join(",")})`)
      .limit(ids.length)
      .with({ halvable: ids.length })
      .toRequest();
  }

  /**
   * How the batcher asks for these rows with those of other queries, unless names are looked up
   * first. A search goes alone, whatever this says.
   */
  private rowsByIds(ids: readonly number[]): RowsByIds | undefined {
    const { fields, exclude, where, lookups } = this.state;
    if (lookups?.length) return undefined;
    return {
      ids,
      like: [this.endpoint, fields, exclude, where].join("\n"),
      request: (ids) => this.pageByIds(ids),
    };
  }

  /**
   * @internal Rows per page when igdb-kit pages through this selection itself: `max` (500), or fewer
   * so that a page stays near `maxBatchBytes` (4 MB) once rows are heavy. A game with its media,
   * companies, dates and websites expanded weighs about 20 KB.
   */
  pageRows(max: number = MAX_LIMIT): number {
    const size = this.runner.pageSize?.(this.endpoint, this.state.fields);
    return Math.max(1, Math.min(max, size?.rows ?? max));
  }

  /** @internal Whether one request should hold this many rows of the selection. */
  fitsOneRequest(rows: number): boolean {
    const size = this.runner.pageSize?.(this.endpoint, this.state.fields);
    return size === undefined || (size.bytes / size.rows) * rows <= size.maxBytes;
  }

  /**
   * Fields to return, as paths: `"name"`, `"cover.image_id"`, `"platforms.*"`, `"*"`. Selecting a
   * sub-field of a relation expands it; otherwise a relation comes back as an id. Replaces any
   * previous selection.
   *
   * ```ts
   * await igdb.games
   *   .select("name", "cover.image_id", "platforms.abbreviation")
   *   .findById(1942);
   * // { id: 1942, name: "…", cover: { id: 480513, image_id: "coaarl" }, platforms: […] }
   * ```
   */
  select<P extends string>(
    ...fields: FieldPath<Endpoints[N], P>[]
  ): QueryOf<N, SelectResult<Endpoints[N], P>> {
    const paths = (fields as unknown[]).flat() as string[]; // select(["name", "cover"])
    for (const path of paths) validatePath(this.entity, path, false);
    return this.with({ fields: [...new Set(paths)], exclude: undefined }) as never;
  }

  /**
   * Leaves selected fields out of the response, at any depth: `select("*", "cover.*").exclude("summary",
   * "cover.url")`. Only fields the selection covers are accepted (IGDB rejects the others once a
   * relation is expanded); `id` is always returned, and an expanded relation is dropped from `select`
   * instead. Call it after `select`, which resets it.
   *
   * ```ts
   * const query = igdb.games
   *   .select("*", "cover.*")
   *   .exclude("tags", "cover.checksum");
   * await query.findById(1942); // every field but these two
   * ```
   */
  exclude<P extends string>(...fields: ExcludePath<R, P>[]): QueryOf<N, ExcludeResult<R, P>> {
    const paths = (fields as unknown[]).flat() as string[];
    for (const path of paths) this.validateExclude(path);
    return this.with({ exclude: [...new Set([...(this.state.exclude ?? []), ...paths])] }) as never;
  }

  private validateExclude(path: string): void {
    validatePath(this.entity, path, false);
    const segments = path.split(".");
    const parent = segments.slice(0, -1).join(".");
    const field = segments[segments.length - 1];
    if (field === "*") throw new QueryError(`IGDB does not allow "*" in exclude (${quoted(path)})`);
    if (field === "id") throw new QueryError(`IGDB always returns ${quoted(path)}: it cannot be excluded`);
    const { fields } = this.state;
    if (fields.some((f) => f.startsWith(`${path}.`))) {
      throw new QueryError(
        `${quoted(path)} is expanded: remove its fields from select() instead of excluding it`,
      );
    }
    const covered = fields.includes(path) || fields.includes(parent ? `${parent}.*` : "*");
    if (!covered) throw new QueryError(`Cannot exclude ${quoted(path)}: it is not selected`);
  }

  /**
   * Filters with a typed builder (`g => g.rating.gte(80)`) or a raw Apicalypse condition. On `games`,
   * the builder also has filters of its own: `g.developedBy(908)`, `g.publishedBy(50)`,
   * `g.releasedIn({...})`. Called again, it adds its condition to the first.
   *
   * ```ts
   * await igdb.games
   *   .select("name")
   *   .where((g) => and(g.mainGames(), g.rating.gte(95), g.rating_count.gte(1000)));
   * // [{ id: 119171, name: "Baldur's Gate III" }]
   * ```
   *
   * Conditions on one relation hold for a single row: `and(g.developedBy(908), g.publishedBy(50))`
   * asks for one company that is both, and matches nothing. A condition two relations away
   * (`involved_companies.company.name`) can take IGDB 27 seconds, after which it gives up: look the
   * id up first, as `named()` and `developedBy()` do.
   *
   * IGDB refuses three filters in every form, so they throw a `QueryError` before the request: a
   * decimal, on the ratings too (`g.rating.gte(89.5)`: filter on 89, then compare the rows);
   * `popularity_primitives.value`, but for `isNull()` and `notNull()`; a part of a `checksum`.
   *
   * A raw condition is sent as it is, unchecked: a field that IGDB replaced, such as `category`,
   * then matches nothing, without an error. It also works on a query typed over several endpoints,
   * such as `igdb[name]` in a loop.
   */
  where(condition: string): this;
  where(condition: (fields: WhereRoot<N>) => Condition): this;
  where(condition: string | ((fields: WhereRoot<N>) => Condition)): this;
  where(condition: string | ((fields: WhereRoot<N>) => Condition)): this {
    if (typeof condition !== "string" && typeof condition !== "function")
      throw new QueryError(`where() takes a function or a text, got ${shown(condition)}`);
    if (typeof condition === "string" && condition.trim() === "") return this;
    const built =
      typeof condition === "string" ? undefined : condition(whereProxy(this.entity) as WhereRoot<N>);
    if (typeof condition === "function" && !isCondition(built))
      throw new QueryError(notACondition(built), { endpoint: this.endpoint });
    const text = built?.text ?? (condition as string);
    const where = this.state.where ? `(${this.state.where}) & (${text})` : text;
    const lookups = built?.lookups.length
      ? [...(this.state.lookups ?? []), ...built.lookups]
      : this.state.lookups;
    return this.with({ where, lookups });
  }

  /**
   * Sorts on one scalar field of this endpoint. IGDB supports a single sort field and silently
   * ignores unknown ones and fields of relations (`cover.width`), so those are rejected here.
   *
   * ```ts
   * await igdb.games.select("name").sort("rating_count", "desc").limit(3);
   * // [{ id: 1020, name: "Grand Theft Auto V" }, { id: 1942, … }, { id: 72, name: "Portal 2" }]
   * ```
   *
   * To rank by a rating, keep the games with enough votes, or games with a single one come first:
   *
   * ```ts
   * await igdb.games
   *   .select("name", "total_rating")
   *   .where((g) => and(g.mainGames(), g.total_rating_count.gte(500)))
   *   .sort("total_rating", "desc")
   *   .limit(3);
   * // [{ id: 1103, name: "Super Metroid", total_rating: 96.1… }, …]
   * ```
   */
  sort(field: ScalarKeys<Endpoints[N]>, direction: "asc" | "desc" = "asc"): this {
    // As Apicalypse says it, "sort rating desc", or "-rating".
    const [, sort, minus, name = "", way] =
      /^\s*(sort\s+)?(-?)([\w.]+)(?:[\s:,]+(asc|desc)(?:ending)?)?\s*(?:[,;].*)?$/is.exec(field) ?? [];
    if (sort || minus || way) {
      checkPath(this.entity, name, true);
      const direction = minus ? "desc" : way?.toLowerCase();
      throw new QueryError(
        direction
          ? `sort() takes one field, then its direction: sort("${name}", "${direction}")`
          : `sort() takes a field alone: sort("${name}")`,
      );
    }
    validatePath(this.entity, field, true);
    if (direction !== "asc" && direction !== "desc")
      throw new QueryError(`sort() takes "asc" or "desc", got ${shown(direction)}`);
    if (this.state.search)
      throw new QueryError("IGDB does not allow sort with search (results are by relevance)");
    return this.with({ sort: { field, direction } });
  }

  /**
   * Full-text search, on searchable endpoints only and never with `sort()`: IGDB returns the rows by
   * relevance, except those of the `search` endpoint, highest id first.
   *
   * IGDB filters a search differently, without an error:
   * - `ne()` or `notIn()` on a field that holds one value also leaves out the rows where it is
   *   empty: write `or(g.rating.isNull(), g.rating.ne(80))` instead to keep them;
   * - a condition two relations away (`involved_companies.company.name`) loses rows, often all of
   *   them: filter on the relation itself, `g.involved_companies.company.named("Nintendo")`.
   *
   * ```ts
   * await igdb.games.select("name").search("elden ring").limit(2);
   * // [{ id: 325591, name: "Elden Ring Nightreign" }, { id: 119133, name: "Elden Ring" }]
   * ```
   */
  search(
    ...[term]: N extends SearchableEndpoint
      ? [term: string]
      : [notSearchable: "This endpoint does not support search"]
  ): this {
    if (!endpoints[this.endpoint].searchable)
      throw new QueryError(`${this.endpoint} does not support search`);
    if (this.state.sort)
      throw new QueryError("IGDB does not allow sort with search (results are by relevance)");
    if (typeof term !== "string") throw new QueryError(`search() takes a text, got ${shown(term)}`);
    return this.with({ search: term });
  }

  /**
   * Number of results, 0 to 500. IGDB defaults to 10.
   *
   * ```ts
   * const genres = await igdb.genres.select("name").limit(500); // every genre
   * ```
   */
  limit(count: number): this {
    if (!Number.isInteger(count) || count < 0 || count > MAX_LIMIT) {
      throw new QueryError(`limit must be an integer between 0 and ${MAX_LIMIT}, got ${shown(count)}`);
    }
    return this.with({ limit: count });
  }

  /**
   * Skips this many results, to read a page: `limit(20).offset(40)` is the third. To read every match,
   * use `iterate()`, which holds while rows are added.
   *
   * ```ts
   * const page = 3;
   * await igdb.games
   *   .select("name")
   *   .sort("rating_count", "desc")
   *   .limit(20)
   *   .offset((page - 1) * 20);
   * ```
   */
  offset(count: number): this {
    if (!Number.isInteger(count) || count < 0)
      throw new QueryError(`offset must be a positive integer, got ${shown(count)}`);
    return this.with({ offset: count });
  }

  /**
   * Caches the response for a day, or `ttlMs` milliseconds, in the client's `cache` store (memory by
   * default). Identical queries then skip IGDB and the rate limit. `false` disables caching for this
   * query.
   *
   * ```ts
   * await igdb.genres
   *   .select("name")
   *   .limit(500)
   *   .cache(); // kept a day
   * ```
   */
  cache(ttlMs: number | false = DAY_MS): this {
    if (ttlMs !== false && (!Number.isFinite(ttlMs) || ttlMs <= 0)) {
      throw new QueryError(`cache() takes a positive duration in milliseconds or false, got ${shown(ttlMs)}`);
    }
    return this.with({ cacheTtlMs: ttlMs === false ? 0 : ttlMs });
  }

  /**
   * The first result, or null.
   *
   * ```ts
   * await igdb.platforms
   *   .select("name")
   *   .where((p) => p.abbreviation.eq("PS5"))
   *   .first();
   * // { id: 167, name: "PlayStation 5" }
   * ```
   */
  first(): Single<R> {
    return new Single(this.runner, this.limit(1).toRequest());
  }

  /**
   * The row with this id, or null. The query's `offset` and `sort` do not apply.
   *
   * ```ts
   * await igdb.games.select("name").findById(1942);
   * // { id: 1942, name: "The Witcher 3: Wild Hunt" }
   * await igdb.games.select("name").findById(999_999_999); // null
   * ```
   *
   * Several started together with the same fields, one per card of a page for example, are sent as
   * one query.
   */
  findById(id: IdOf<Endpoints[N]>): Single<R> {
    return new Single(this.runner, this.oneById(id));
  }

  /**
   * The first result; throws `NotFoundError` when nothing matches.
   *
   * ```ts
   * const { id } = await igdb.platforms
   *   .where((p) => p.slug.eq("ps5"))
   *   .firstOrThrow();
   * id; // 167
   * ```
   */
  firstOrThrow(): SingleOrThrow<R> {
    return new SingleOrThrow(this.runner, this.limit(1).toRequest(), `No ${this.endpoint} matched the query`);
  }

  /**
   * The row with this id; throws `NotFoundError` when it does not exist (or the `where` excludes it).
   *
   * ```ts
   * const { name } = await igdb.games.select("name").findByIdOrThrow(1942);
   * name; // "The Witcher 3: Wild Hunt"
   * ```
   */
  findByIdOrThrow(id: IdOf<Endpoints[N]>): SingleOrThrow<R> {
    return new SingleOrThrow(this.runner, this.oneById(id), `No ${this.endpoint} with id ${id}`);
  }

  /**
   * The rows with these ids, in the order given.
   *
   * ```ts
   * await igdb.games.select("name").findByIds([1942, 1020]);
   * // [{ id: 1942, name: "The Witcher 3: Wild Hunt" }, { id: 1020, name: "Grand Theft Auto V" }]
   * ```
   *
   * One row per id: an id given twice comes once, where it first appears, and an id IGDB does not
   * have is left out. The query's `offset` and `sort` do not apply. For a long list,
   * `sync({ ids })` reads the rows page by page instead of holding them all.
   *
   * How it reads: 500 ids at a time, fewer when the selected rows are heavy, sent together in
   * multiqueries. A part IGDB finds too heavy, or of 100 rows or more that gets no answer in time,
   * is asked again in two halves. Nothing is sent before the query is awaited.
   */
  findByIds(ids: readonly IdOf<Endpoints[N]>[]): Task<R[]> {
    return new Task((execute) => this.runFindByIds(ids, execute));
  }

  /** `findByIds()`, run. */
  private async runFindByIds(ids: readonly number[], options: ExecuteOptions): Promise<R[]> {
    const unique = toIds(ids, "findByIds()");
    const query = this.byIds();
    const size = query.pageRows();
    const pages = await Promise.all(chunk(unique, size).map((some) => query.readIds(some, options)));
    const byId = new Map<number, R>();
    for (const page of pages) for (const item of page) byId.set((item as { id: number }).id, item);
    return unique.flatMap((id) => (byId.has(id) ? [byId.get(id) as R] : []));
  }

  /** The rows with these ids, read in halves when IGDB finds them too heavy together. */
  private async readIds(ids: readonly number[], options: ExecuteOptions | undefined): Promise<R[]> {
    const request = { ...this.pageByIds(ids), byIds: this.rowsByIds(ids) };
    try {
      return this.parse(await this.runner.run(request, options));
    } catch (error) {
      if (ids.length === 1 || !tooHeavy(error)) throw error;
      // Each half goes alone: batched together, they would make the same request again.
      const alone = { ...options, batch: false };
      const middle = Math.ceil(ids.length / 2);
      const halves = await Promise.all([
        this.readIds(ids.slice(0, middle), alone),
        this.readIds(ids.slice(middle), alone),
      ]);
      return halves.flat();
    }
  }

  /**
   * The rows whose `field` points to each of these ids, such as the editions of games, their DLCs
   * or the subsidiaries of companies, as a map from id to rows.
   *
   * ```ts
   * const editions = await igdb.games
   *   .select("name")
   *   .findBy("version_parent", [1942]);
   * editions.get(1942)?.[0];
   * // { id: 22439, name: "The Witcher 3: Wild Hunt - Game of the Year Edition" }
   * ```
   *
   * Every row comes back, not just 10, and every id is in the map, with an empty array when nothing
   * points to it. The query's fields and `where` apply to the rows, its `sort` and `limit` to each
   * id's rows.
   *
   * Any relation or `..._id` field works, including the 95 relations that have no field back:
   * on games, `"version_parent"` gives the editions, `"parent_game"` the DLCs, mods and remakes,
   * `"bundles"` the games in a bundle; `igdb.companies.findBy("parent", ids)` gives the
   * subsidiaries. A row that points to several of the ids is under each, and the sort field need
   * not be selected.
   */
  findBy<F extends string>(
    // `F` is a text whatever the table: TypeScript then takes one call for several of them, such as
    // `igdb[table].findBy("game", ids)`.
    field: (F & LinkField<Endpoints[N]>) | (F extends LinkField<Endpoints[N]> ? F : LinkField<Endpoints[N]>),
    ids: readonly IdOf<LinkedRow<Endpoints[N], F & keyof Endpoints[N]>>[],
  ): Task<Map<number, R[]>> {
    return new Task(async (execute) => {
      if (!isLinkField(this.endpoint, field)) {
        throw new QueryError(
          `findBy() needs a relation or an ..._id field of ${this.endpoint}, got ${shown(field)}`,
        );
      }
      return findByLink<R>(this as never, field, ids, execute);
    });
  }

  /**
   * The field of this query's rows that points to games, for a view (`with`) and `findByGames()`,
   * when it is not the endpoint's own `game` field: `igdb.games.select("name", "version_title")
   * .linkedBy("version_parent")` lists a game's editions, `linkedBy("parent_game")` its DLCs, mods
   * and other children, `linkedBy("bundles")` the content of a bundle.
   *
   * ```ts
   * const page = igdb.defineView("games", {
   *   select: ["name"],
   *   with: {
   *     editions: igdb.games
   *       .select("name", "version_title")
   *       .linkedBy("version_parent"),
   *   },
   * });
   * const witcher = await page.findById(1942);
   * witcher?.editions[0];
   * // { id: 22439, version_title: "Game of the Year Edition", … }
   * ```
   */
  linkedBy(field: GameLinkField<Endpoints[N]>): this {
    if (!isGameLinkField(this.endpoint, field)) {
      throw new QueryError(
        `linkedBy() needs a field of ${this.endpoint} that points to games, got ${shown(field)}`,
      );
    }
    return this.with({ link: field });
  }

  /**
   * The ids among these that IGDB no longer has, each with the reason and the replacement when IGDB
   * gives them.
   *
   * ```ts
   * const gone = await igdb.games.removed(storedIds);
   * // [{ id: 422306, reason: "Duplicate", replacement: 399156 }, { id: 202354, reason: "Invalid", replacement: null }]
   * ```
   *
   * For a local copy: `sync({ since })` never shows a deletion, and webhooks miss those made while
   * you were not listening. The reason and the row that replaces a duplicate come from IGDB's
   * `reports`, which cover games, companies and game localizations; most deletions have no report.
   * Ids are checked 500 per query, batched; the query's fields and `where` are not used.
   */
  removed(ids: readonly IdOf<Endpoints[N]>[]): Task<RemovedRow[]> {
    return new Task((execute) =>
      removedRows((endpoint, state) => new Query(this.runner, endpoint, state), this.endpoint, ids, execute),
    );
  }

  /**
   * Number of rows matching the `where` (and `search`).
   *
   * ```ts
   * await igdb.games
   *   .where((g) => g.platforms.any(Platform.PlayStation5))
   *   .count();
   * // over 15,000
   * ```
   */
  count(): Count {
    return new Count(this.runner, this.toRequest("count"));
  }

  /**
   * The page and the total number of matches in one call (from the `x-count` header). The total is
   * approximate with `search`. Not batchable.
   *
   * ```ts
   * const page = await igdb.games
   *   .select("name")
   *   .where((g) => g.rating.gte(90))
   *   .limit(20)
   *   .withCount();
   * page.total; // over 1,200
   * page.hasMore; // true
   * ```
   */
  withCount(): WithCount<R> {
    return new WithCount(this.runner, this.toRequest(), this.state.offset ?? 0, this.state.limit ?? 10);
  }

  /**
   * @internal The rows, with the `x-count` total when the response has it: a query sent alone does,
   * a block of a multiquery does not. Batched like `execute()`, unlike `withCount()`.
   */
  async rowsAndTotal(options?: ExecuteOptions): Promise<{ rows: R[]; total: number | undefined }> {
    const response = await this.runner.run(this.toRequest(), options);
    return { rows: this.parse(response), total: response.total };
  }

  /**
   * Iterates over every match with an id cursor (`where id > last; sort id asc`), `pageSize` (1 to
   * 500, default 500) at a time, fewer when the selected rows are heavy. Stable even if rows are
   * added meanwhile, and fast at any depth unlike `offset`.
   *
   * ```ts
   * const ps5 = igdb.games
   *   .select("name")
   *   .where((g) => g.platforms.any(Platform.PlayStation5));
   * for await (const game of ps5.iterate()) {
   *   console.log(game.id, game.name);
   * }
   * ```
   *
   * Rows come in the order of their id, and any other `sort()` throws: sort them once read. A page
   * IGDB finds too heavy, or too long to build, is asked again at half its size.
   */
  async *iterate(
    options: ExecuteOptions & {
      /** Rows read at a time, 1 to 500. Default 500, fewer when they are heavy. */
      pageSize?: number;
    } = {},
  ): AsyncGenerator<R, void, undefined> {
    for await (const page of this.iteratePages(options)) yield* page;
  }

  /** @internal `iterate()`, a page at a time. */
  async *iteratePages(
    options: ExecuteOptions & { pageSize?: number } = {},
  ): AsyncGenerator<R[], void, undefined> {
    this.idOrder("iterate()");
    const { pageSize = MAX_LIMIT } = options;
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > MAX_LIMIT) {
      throw new QueryError(`pageSize must be an integer between 1 and ${MAX_LIMIT}, got ${shown(pageSize)}`);
    }
    yield* this.cursorPages(options);
  }

  /**
   * Every match, page by page, to copy an endpoint into your own storage.
   *
   * ```ts
   * for await (const page of igdb.games.select("*").sync({ since: "2026-12-01" })) {
   *   await db.saveGames(page); // up to 500 games
   * }
   * ```
   *
   * Pass `since` to get only what changed: ten minutes before the previous sync started, since
   * `updated_at` follows IGDB's clock and a row can change while a sync reads. Pages arrive in id
   * order, at `background` priority, so interactive queries pass first.
   *
   * With `ids`, a page asks for its rows by id instead: the first alone, then up to `concurrency`
   * at once. An empty `ids` gives nothing, without a request. In a loop over endpoint names,
   * `since` is accepted when every endpoint of the list has an `updated_at`.
   *
   * A sync that stopped halfway goes on from the last id it saved, with the same `since`:
   *
   * ```ts
   * const { lastId, since } = await db.checkpoint("games");
   * const rest = igdb.games.select("*").where((g) => g.id.gt(lastId));
   * for await (const page of rest.sync({ since })) {
   *   await db.saveGames(page); // and the id of its last game, in the same transaction
   * }
   * ```
   *
   * The next `since` then comes from the time the stopped sync started, not from the restart.
   *
   * How it reads: the first page goes out with the count, the others in parallel, grouped in
   * multiqueries. Each starts on the last row of the previous one: when rows are added or removed
   * meanwhile, the ones in between are read again, so none is missed. A page IGDB refuses for its
   * size, or that gets no answer in time, is asked again in halves. Any error that lasts ends the
   * sync. All 79,000 companies with two fields take 17 requests and 5 seconds; the 397,000 games
   * with every field, about 265 requests, 90 seconds and 770 MB (December 2026).
   */
  async *sync(
    options: SyncOptions &
      ("updated_at" extends keyof Endpoints[N]
        ? {
            /**
             * Only the rows whose `updated_at` is at or after this date. 23 endpoints have no
             * `updated_at`, and refuse it: `covers`, `screenshots`, `artworks`, `websites`,
             * `game_videos`, `alternative_names`, `age_ratings`, `platform_versions`, `search`…
             * Read their rows by `ids`.
             */
            since?: DateInput | undefined;
          }
        : { since?: never }) = {},
  ): AsyncGenerator<R[], void, undefined> {
    if (this.state.search) throw new QueryError("sync() cannot be combined with search");
    this.idOrder("sync()");
    const { concurrency = 40, cursorThreshold = 0, since: _, ids, ...execute } = options;
    const executeOptions: ExecuteOptions = { ...execute, priority: execute.priority ?? "background" };
    let query: Query<N, R> = this.with({
      fields: this.fieldsWithId(),
      sort: { field: "id", direction: "asc" },
      offset: undefined,
      limit: undefined,
    });
    if (options.since !== undefined) {
      if (!(entities[this.entity] && "updated_at" in (entities[this.entity] as object))) {
        throw new QueryError(`${this.endpoint} has no updated_at field: sync it without since`);
      }
      query = query.where(`updated_at >= ${dateSeconds(options.since, "since")}`);
    }
    if (ids !== undefined) {
      yield* query.idPages(typeof ids === "number" ? [ids] : ids, concurrency, executeOptions);
      return;
    }

    // Pages are segments of the matches in id order. Each starts on the last row of the previous one
    // and asks for the rows after its anchor, the furthest row read when it is planned, skipping
    // those up to its start: offsets stay within the pages in flight.
    const segments: SyncSegment<R>[] = [];
    /** The last row of each page read. */
    const ends: SyncAnchor[] = [];
    let anchor: SyncAnchor = { id: -1, position: -1 };
    /** Matches to read: the count, or less once a page comes back short. */
    let total = Number.POSITIVE_INFINITY;
    /** Position the next segment starts at: the last row of the last one planned. */
    let next = 0;
    /** Up to `cursorThreshold` matches, the rows after the first page are read with an id cursor. */
    let planning = true;
    let cap = MAX_LIMIT;
    let used = 0;
    let window = 1;
    let wave = 1;
    let stopped = false;

    const plan = (start: number, size: number): SyncSegment<R> => {
      const segment = { anchor, start: Math.max(start, anchor.position + 1), size };
      segments.push(segment);
      // Pages of one row cannot share one.
      next = segment.start + size - (size > 1 ? 1 : 0);
      return segment;
    };
    /** Reads `segment`, in two halves when IGDB finds it too heavy. */
    const read = (segment: SyncSegment<R>) => {
      used++;
      // A half skips from the closest row read since, in case the skip made IGDB time out, and goes
      // alone, so that it fails alone.
      if (segment.split) {
        segment.anchor = ends.reduce(
          (best, end) => (end.position < segment.start && end.position > best.position ? end : best),
          segment.anchor,
        );
      }
      // Starts on the next microtask, once `segment.reading` is set; still in the same batch.
      const reading = Promise.resolve().then(async () => {
        try {
          const skip = segment.start - segment.anchor.position - 1;
          const page = query
            .where(`id > ${segment.anchor.id}`)
            .limit(segment.size)
            .with({ halvable: segment.size, proven: ends.length > 0 });
          const rows = await (skip > 0 ? page.offset(skip) : page).execute(
            segment.split ? { ...executeOptions, batch: false } : executeOptions,
          );
          segment.rows = rows;
          if (rows.length === 0) used--;
          if (rows.length > 0) {
            const end = {
              id: (rows[rows.length - 1] as { id: number }).id,
              position: segment.start + rows.length - 1,
            };
            ends.push(end);
            if (end.position > anchor.position) anchor = end;
          }
          // A short page holds the last matches.
          if (rows.length < segment.size) total = Math.min(total, segment.start + rows.length);
        } catch (error) {
          used--;
          if (segment.size > 1 && tooHeavy(error)) {
            // Halves of the same size, the second starting on the last row of the first as segments
            // do (two rows make two pages of one), unless it starts past the matches: the first one
            // then shows whether rows were added.
            const half = segment.size > 2 ? Math.ceil((segment.size + 1) / 2) : 1;
            cap = Math.min(cap, half);
            const start = segment.start + Math.max(1, half - 1);
            const size = segment.start + segment.size - start;
            if (start < total) {
              segments.splice(segments.indexOf(segment) + 1, 0, {
                anchor: segment.anchor,
                start,
                size,
                split: true,
              });
            }
            segment.size = half;
            segment.split = true;
          } else segment.failed = { error };
        } finally {
          segment.reading = undefined;
        }
        pump();
      });
      reading.catch(() => {}); // awaited when the segment comes first
      segment.reading = reading;
    };
    /**
     * Reads the halves of split segments, in order, then plans new segments, up to the window. Waits
     * until a wave of requests fits, so that they leave together, unless the reader waits on the
     * first segment (`now`): it then leaves with the next ones, a wave past the window at most.
     */
    const pump = (now = false) => {
      if (stopped || segments.some((segment) => segment.failed)) return;
      if (!now && window - used < wave) return;
      for (const segment of segments) {
        if (used >= (now ? window + wave : window)) break;
        if (!segment.rows && !segment.reading && segment.start < total) read(segment);
      }
      // Up to the position after the last match, so that a full last page means rows were added.
      while (planning && next < total && used < window) read(plan(next, query.pageRows(cap)));
    };

    try {
      // The count goes out with the first page, in one multiquery. That page also tells what a row
      // of this selection weighs, before the next pages are sized and packed.
      const first = plan(0, query.pageRows());
      read(first);
      const [count] = await Promise.all([query.count().execute(executeOptions), first.reading]);
      total = Math.min(total, count);
      planning = count > cursorThreshold;
      const pageBytes = this.runner.pageSize?.(query.endpoint, query.state.fields).bytes ?? 0;
      // Pages being read, or read and not yet yielded. A wave more is read on while the reader waits
      // (see pump), so the window takes 80% of the bytes allowed.
      window = Math.max(
        1,
        Math.min(concurrency, Math.floor((SYNC_BYTES_IN_FLIGHT * 0.8) / Math.max(pageBytes, 1))),
      );
      // Requests leave in groups, which automatic batching packs into multiqueries.
      wave = Math.min(SYNC_WAVE, Math.ceil(window / 4));

      let last = -1;
      let more = false;
      while (segments.length > 0) {
        const head = segments[0] as SyncSegment<R>;
        const rows = head.rows;
        if (rows) {
          segments.shift();
          if (rows.length > 0) used--;
          pump();
          const skipped = head.start > head.anchor.position + 1;
          // A full page may have more rows after it; so may an empty one that skipped rows, if
          // matches were deleted since its offset was planned.
          more = rows.length === head.size || (rows.length === 0 && skipped);
          const start = (rows[0] as { id: number } | undefined)?.id;
          // A page that skipped rows and starts past the last one yielded: matches changed since its
          // offset was planned, so the rows in between are read again.
          if (start !== undefined && start > last && skipped) {
            const gap = query
              .where(`id < ${start}`)
              .cursorPages({ ...executeOptions, pageSize: cap, after: last });
            for await (const page of gap) {
              last = (page[page.length - 1] as { id: number }).id;
              yield page;
            }
          }
          const from = rows.findIndex((row) => (row as { id: number }).id > last);
          if (from >= 0) {
            last = (rows[rows.length - 1] as { id: number }).id;
            yield from === 0 ? rows : rows.slice(from);
          }
        } else if (head.failed) {
          throw head.failed.error;
        } else if (head.reading) {
          await head.reading;
        } else if (head.start >= total) {
          segments.shift(); // a half planned past the matches, before a short page showed where they end
        } else {
          pump(true);
          if (!head.reading) read(head); // the next segment in order is read even past the window
        }
      }
      // The last page was full, or empty while rows matched: read on after the last row yielded.
      if (more) yield* query.cursorPages({ ...executeOptions, pageSize: cap, after: last });
    } finally {
      stopped = true;
    }
  }

  /**
   * `sync({ ids })`: the rows with these ids, in id order, a page of ids at a time. The first page
   * goes alone and tells what a row of this selection weighs; up to `concurrency` pages, about 64 MB,
   * are then requested or waiting at once.
   */
  private async *idPages(
    ids: readonly number[],
    concurrency: number,
    options: ExecuteOptions,
  ): AsyncGenerator<R[], void, undefined> {
    const sorted = toIds(ids, "sync({ ids })").sort((a, b) => a - b);
    const pages: Promise<R[]>[] = [];
    let next = 0;
    let window: number | undefined;
    const read = () => {
      const some = sorted.slice(next, next + this.pageRows());
      next += some.length;
      const page = this.with({ proven: window !== undefined }).readIds(some, options);
      page.catch(() => {}); // awaited in order below
      pages.push(page);
    };
    if (sorted.length > 0) read();
    while (pages.length > 0) {
      const rows = await (pages.shift() as Promise<R[]>);
      if (window === undefined) {
        const pageBytes = this.runner.pageSize?.(this.endpoint, this.state.fields).bytes ?? 0;
        window = Math.max(
          1,
          Math.min(concurrency, Math.floor(SYNC_BYTES_IN_FLIGHT / Math.max(pageBytes, 1))),
        );
      }
      while (next < sorted.length && pages.length < window) read();
      if (rows.length > 0) yield rows;
    }
  }

  /** Throws when the query sorts on anything but the id: the method reads in id order. */
  private idOrder(method: string): void {
    const { sort } = this.state;
    if (sort && (sort.field !== "id" || sort.direction !== "asc")) {
      throw new QueryError(`${method} reads in id order: remove sort(), then sort the rows you read`);
    }
  }

  private fieldsWithId(): readonly string[] {
    const { fields } = this.state;
    return fields.length && !fields.includes("id") && !fields.includes("*") ? [...fields, "id"] : fields;
  }

  /**
   * @internal Every match after the id `after` (default: all), page by page in id order, with an id
   * cursor. A page holds `pageSize` rows (default 500), fewer when rows are heavy; a page IGDB finds
   * too heavy, or of 100 rows or more that gets no answer in time, is asked again at half the size,
   * and later pages stay at most that size. They then go alone: the pages of other queries in the
   * same multiquery can be what made it too heavy.
   */
  async *cursorPages(
    options: ExecuteOptions & { pageSize?: number | undefined; after?: number | undefined } = {},
  ): AsyncGenerator<R[], void, undefined> {
    if (this.state.search) throw new QueryError("iterate() cannot be combined with search");
    const { pageSize = MAX_LIMIT, after = -1, ...given } = options;
    let execute: ExecuteOptions = given;
    const base = this.with({
      fields: this.fieldsWithId(),
      sort: { field: "id", direction: "asc" },
      offset: undefined,
    });
    let last = after;
    let cap = pageSize;
    let size = base.pageRows(cap);
    for (;;) {
      let page: R[];
      try {
        page = await base
          .where(`id > ${last}`)
          .limit(size)
          .with({ halvable: size, proven: last >= 0 })
          .execute(execute);
      } catch (error) {
        if (size === 1 || !tooHeavy(error)) throw error;
        execute = { ...given, batch: false };
        cap = Math.ceil(size / 2);
        size = cap;
        continue;
      }
      if (page.length > 0) yield page;
      if (page.length < size) return;
      last = (page[page.length - 1] as { id: number }).id;
      size = base.pageRows(cap);
    }
  }

  /** @internal */
  toRequest(kind: "list" | "count" = "list"): QueryRequest {
    const {
      fields,
      exclude,
      where,
      sort,
      search,
      limit,
      offset,
      cacheTtlMs,
      expectedRows,
      lookups,
      halvable,
      proven,
      inPages,
    } = this.state;
    const lines: string[] = [];
    if (kind === "list" && fields.length) lines.push(`fields ${fields.join(",")};`);
    // One line for every excluded field: IGDB rejects a second `exclude` line.
    if (kind === "list" && exclude?.length) lines.push(`exclude ${exclude.join(",")};`);
    if (search !== undefined) lines.push(`search ${JSON.stringify(search)};`);
    if (where) lines.push(`where ${where};`);
    if (kind === "list") {
      if (sort) lines.push(`sort ${sort.field} ${sort.direction};`);
      if (limit !== undefined) lines.push(`limit ${limit};`);
      if (offset !== undefined) lines.push(`offset ${offset};`);
    }
    const body = lines.join(" ");
    const bytes = new TextEncoder().encode(body).length;
    if (bytes > MAX_BODY_BYTES) {
      throw new QueryError(
        `Query body is ${bytes} bytes, above IGDB's limit of ${MAX_BODY_BYTES}: split long id lists (findByIds does it)`,
        { endpoint: this.endpoint },
      );
    }
    return {
      endpoint: this.endpoint,
      path: kind === "count" ? `${this.endpoint}/count` : this.endpoint,
      body,
      kind,
      hasSearch: search !== undefined,
      fields,
      limit: kind === "count" ? 0 : (expectedRows ?? limit ?? 10),
      maxRows: kind === "count" ? 0 : (limit ?? 10),
      cacheTtlMs,
      ...(lookups?.length ? { lookups } : {}),
      ...(halvable !== undefined && halvable > 1 && kind === "list" ? { halvable } : {}),
      ...(proven ? { proven } : {}),
      ...(inPages || halvable !== undefined ? { inPages: true } : {}),
    };
  }

  /** @internal */
  parse(response: RawResponse): R[] {
    return response.data as R[];
  }
}

/** The query on `games`: a `Query` with the methods that only work on games. */
export class GamesQuery<R = { id: number }> extends Query<"games", R> {
  /**
   * The games behind store ids, such as Steam app ids, as a map from each id found to its game.
   *
   * ```ts
   * const { Steam } = ExternalGameSource;
   * const games = await igdb.games
   *   .select("name")
   *   .findByExternalIds(Steam, ["292030"]);
   * games.get("292030"); // { id: 1942, name: "The Witcher 3: Wild Hunt" }
   * ```
   *
   * An id IGDB does not know is missing from the map, and so is an id whose game the query's
   * `where` leaves out. Give any number of ids, as texts or numbers: they are read 100 at a time,
   * each with its game, grouped in as few requests as IGDB allows.
   *
   * A Microsoft Store product is under `Microsoft` or, for some games such as Hollow Knight:
   * Silksong, only under `XboxGamePassUltimateCloud`: look it up in both. An Xbox 360 game's uuid
   * is under `XboxMarketplace` as it is, and under `Microsoft` after `"xbox360"`. PlayStation ids
   * are the store's concepts, under `PlaystationStoreUS`.
   */
  findByExternalIds(
    source: IdOf<ExternalGameSource>,
    uids: readonly (string | number)[],
  ): Task<Map<string, R>> {
    return new Task((execute) => this.runFindByExternalIds(source, uids, execute));
  }

  /** `findByExternalIds()`, run. */
  private async runFindByExternalIds(
    source: number,
    uids: readonly (string | number)[],
    options: ExecuteOptions,
  ): Promise<Map<string, R>> {
    const products = new Query<EndpointName, ExternalRow<R>>(this.runner, "external_games", {
      fields: ["uid", "game"],
      where: `external_game_source = ${toId(source)}`,
    });
    if (!Array.isArray(uids))
      throw new QueryError(`findByExternalIds() takes a list of ids, got ${shown(uids)}`);
    if (uids.length === 0) return new Map();
    const games = this.with(await this.idsOfNames(options));
    return gamesByUid<R>(
      rowsOfGames(products, games),
      (ids) => games.findByIds(ids).execute(options),
      [...new Set(uids.map(String))],
      options,
    );
  }

  /**
   * The most popular games by one PopScore type, such as `PopularityType.IGDBPlaying` or
   * `PopularityType.SteamGlobalTopSellers`, each with its score.
   *
   * ```ts
   * const trending = await igdb.games
   *   .select("name")
   *   .limit(10)
   *   .popular(PopularityType.IGDBPlaying);
   * trending[0]; // { game: { id: 17269, name: "Roblox" }, value: 0.0073 }
   * ```
   *
   * The query's fields and `where` apply to the games, its `limit` (10 by default) and `offset`
   * pick the page of the ranking, and `sort` throws.
   *
   * How it reads: the 500 most popular games first, which are enough for most pages, in two
   * requests. Otherwise the next ones, several pages at once, until enough games match or `maxRows`
   * rows were read. When the `where` matches 10,000 games or fewer, their own rows are read if the
   * ranking holds too few of them, so the page is exact. With more than 10,000, the list can be
   * shorter than the page: `incomplete: "throw"` makes it throw instead.
   */
  popular(
    type: IdOf<PopularityType>,
    options: PopularOptions = {},
  ): Task<
    {
      /** The game as selected. */
      game: R;
      /** Its PopScore, to compare within one type only. */
      value: number;
    }[]
  > {
    return new Task((execute) => this.runPopular(type, options, execute));
  }

  /** `popular()`, run. */
  private async runPopular(
    type: number,
    options: PopularOptions,
    execute: ExecuteOptions,
  ): Promise<{ game: R; value: number }[]> {
    if (this.state.search) throw new QueryError("popular() cannot be combined with search");
    const page = this.rankingPage("popular()");
    const rows = new Query<EndpointName, PopularityRow>(this.runner, "popularity_primitives", {
      inPages: true,
      fields: ["game_id", "value"],
      where: `popularity_type = ${toId(type)}`,
      sort: { field: "value", direction: "desc" },
      cacheTtlMs: this.state.cacheTtlMs,
    });
    return popularGames(rows, this.rankedGames(), page, options, execute);
  }

  /** @internal This query's filter with its names replaced by ids, which rows of another table can say too. */
  async idsOfNames(execute: ExecuteOptions): Promise<Pick<QueryState, "where" | "lookups">> {
    const { where, lookups } = this.state;
    if (where === undefined || !lookups?.length) return { where };
    return { where: await namesToIds(where, lookups, this.runner, execute), lookups: undefined };
  }

  /** The games this query selects and filters, for a ranking. */
  private rankedGames(): RankedGames<R> {
    const size = this.runner.pageSize?.(this.endpoint, this.state.fields);
    return {
      find: (ids, execute, expectedRows) => this.with({ expectedRows }).findByIds(ids).execute(execute),
      ids: gameIds(this as never),
      filtered: Boolean(this.state.where),
      light: this.pageRows() === MAX_LIMIT,
      rowBytes: size === undefined ? 0 : size.bytes / size.rows,
    };
  }

  /**
   * The page of games a ranking returns (`popular()`, `weightedPopular()`): the query's `limit`
   * (default 10) and `offset`. The ranking sets the order, so a `sort` throws.
   */
  private rankingPage(method: string): { limit: number; offset: number } {
    if (this.state.sort) throw new QueryError(`${method} returns games in popularity order: remove sort()`);
    const limit = this.state.limit ?? 10;
    if (!Number.isInteger(limit) || limit < 0 || limit > MAX_LIMIT) {
      throw new QueryError(`limit must be an integer between 0 and ${MAX_LIMIT}, got ${shown(limit)}`);
    }
    return { limit, offset: this.state.offset ?? 0 };
  }

  /**
   * The most popular games by a mix of PopScore types, each with its weight.
   *
   * ```ts
   * const [top] = await igdb.games
   *   .select("name")
   *   .limit(10)
   *   .weightedPopular({
   *     [PopularityType.IGDBWantToPlay]: 0.6,
   *     [PopularityType.IGDBPlaying]: 0.4,
   *   });
   * top; // { game: { id: 52189, name: "Grand Theft Auto VI" }, score, values }
   * ```
   *
   * Each type is scaled by its top value before it is weighted. A game without a row in a type
   * counts for 0 there, and has `null` in `values`. A negative weight lowers a score. The query's
   * fields and `where` apply to the games, its `limit` (10 by default) and `offset` pick the page,
   * and `sort` throws.
   *
   * How it reads: each round takes 500 rows per type with a positive weight, then the other types
   * and the games of the new ids, about two requests. It stops once no unread game can enter the
   * page. When the `where` matches 10,000 games or fewer and the first round does not settle the
   * top, their own rows are scored instead, at once below 500 games. Otherwise a type stops after
   * `maxRows` rows, and the top may not be settled: `incomplete: "throw"` then makes it throw.
   */
  weightedPopular(
    weights: PopularityWeights,
    options: WeightedPopularOptions = {},
  ): Task<WeightedPopular<R>[]> {
    return new Task((execute) => this.runWeightedPopular(weights, options, execute));
  }

  /** `weightedPopular()`, run. */
  private async runWeightedPopular(
    weights: PopularityWeights,
    options: WeightedPopularOptions,
    execute: ExecuteOptions,
  ): Promise<WeightedPopular<R>[]> {
    if (this.state.search) throw new QueryError("weightedPopular() cannot be combined with search");
    const page = this.rankingPage("weightedPopular()");
    const rows = new Query<EndpointName, PopularityRow>(this.runner, "popularity_primitives", {
      inPages: true,
      fields: ["game_id", "popularity_type", "value"],
      sort: { field: "value", direction: "desc" },
      cacheTtlMs: this.state.cacheTtlMs,
    });
    return weightedPopular(rows, this.rankedGames(), weights, page, options, execute);
  }

  /**
   * The release calendar of a window: one entry per game released in it, with its most precise
   * release and every release in the window.
   *
   * ```ts
   * const january = await igdb.games
   *   .select("name")
   *   .where((g) => g.mainGames())
   *   .releases({
   *     from: "2027-01-01",
   *     to: "2027-02-01",
   *     platforms: Platform.PlayStation5,
   *   });
   * january[0];
   * // { game: { … }, release: { precision: "month", human: "Jan 2027", … }, releases: […] }
   * ```
   *
   * A date IGDB knows only by its month, quarter or year (`Q4 2026`) has that `precision`, and is
   * included when its whole period is in the window: `match: "overlap"` takes every period that
   * overlaps it. The query's fields and `where` apply to the games; its `limit` and `offset`, when
   * set, page the entries, and `sort` throws.
   *
   * How it reads: the release dates of the games that match are counted and come 500 at a time, each
   * with its game. Up to 500 dates, as for a month on PlayStation 5 or a year of one publisher, are
   * one request. The games take another one when the selected fields are heavy, with an `exclude()`,
   * and when the `where` goes two relations away (`g.involved_companies.company.country`) or is
   * longer than 2,000 characters: every date of the window is then read.
   */
  releases(options: ReleasesOptions): Task<ReleaseCalendarEntry<R>[]> {
    return new Task((execute) => this.runReleases(options, execute));
  }

  /** `releases()`, run. */
  private async runReleases(
    options: ReleasesOptions,
    execute: ExecuteOptions,
  ): Promise<ReleaseCalendarEntry<R>[]> {
    if (this.state.search) throw new QueryError("releases() cannot be combined with search");
    if (this.state.sort) throw new QueryError("releases() returns games by release date: remove sort()");
    const dates = new Query<EndpointName, ReleaseRow>(this.runner, "release_dates", {
      fields: RELEASE_FIELDS,
      sort: { field: "id", direction: "asc" },
      inPages: true,
    });
    const games = this.with(await this.idsOfNames(execute));
    const entries = await releaseCalendar<R>(
      rowsOfGames(dates, games),
      (ids) => games.findByIds(ids).execute(execute),
      options,
      execute,
    );
    const { limit, offset = 0 } = this.state;
    return limit === undefined ? entries.slice(offset) : entries.slice(offset, offset + limit);
  }

  /**
   * A game and every game related to it, in one request: its parent, its editions, its DLCs and
   * remakes, its bundles, its series.
   *
   * ```ts
   * const family = await igdb.games.select("name", "cover.image_id").family(1942);
   * // { game, parent, editions, children, bundles, contents, series }
   * ```
   *
   * Every game comes with the fields of this query, and the lists are in release order, undated
   * games last. A child has its `relation` to the game: `"dlc"`, `"expansion"`, `"mod"`... Null when
   * the game does not exist. `where`, `search`, `sort`, `limit` and `offset` throw: the family is
   * read whole.
   *
   * It also finds what no field of the game lists: every game whose `parent_game` it is (mods,
   * episodes, seasons, packs and updates among them), the games it contains when it is a bundle,
   * and all the games of its series. One multiquery of six blocks; a list of more than 500 games
   * takes more pages.
   */
  family(id: number): Task<GameFamily<R> | null> {
    return new Task(async (execute) => {
      this.readsWhole("family()");
      return gameFamily(this, this.maker(), toId(id), execute);
    });
  }

  /**
   * The games of a series (`collections`), such as The Legend of Zelda, 106, in release order, each
   * with the series it is in and whether it is a spin-off.
   *
   * ```ts
   * const zelda = await igdb.games
   *   .select("name", "first_release_date")
   *   .series(106, { subseries: true });
   * zelda[0]; // { game: { … }, collection: { id: 106, name: "The Legend of Zelda" }, spinoff: false }
   * ```
   *
   * `subseries` adds the games of its sub-series and story arcs; `spinoffs: false` leaves spin-offs
   * out. A series is the editorial line of games; a franchise (`g.franchises`) is a wider universe
   * that also holds editions, packs and crossovers.
   *
   * Every game comes with the fields of this query, and undated games are last. `where`, `search`,
   * `sort`, `limit` and `offset` throw.
   */
  series(collectionId: number, options: SeriesOptions = {}): Task<SeriesGame<R>[]> {
    return new Task(async (execute) => {
      this.readsWhole("series()");
      return seriesGames(this, this.maker(), toId(collectionId), { ...options, ...execute });
    });
  }

  /**
   * The games of a company, each with its roles in it: `developer`, `publisher`, `porting`,
   * `supporting`.
   *
   * ```ts
   * const fromSoftware = await igdb.games
   *   .select("name")
   *   .catalog(1012, { roles: ["developer"] });
   * fromSoftware[0];
   * // { game: { id: 7422, name: "King's Field" }, roles: ["developer"], companies: [1012] }
   * ```
   *
   * Read from `involved_companies` in one pass: about ten times faster than the filters
   * `developedBy()` and `publishedBy()`. `roles` keeps the games where the company had one of them.
   * `includeSubsidiaries` adds its subsidiaries at every depth (`companies.parent`), and
   * `companies` then says which of them worked on each game.
   *
   * In release order, undated games last. Every game comes with the fields of this query; `where`,
   * `search`, `sort`, `limit` and `offset` throw. A company that was renamed or merged
   * (`changed_company_id`) keeps its own games.
   */
  catalog(companyId: number, options: CatalogOptions = {}): Task<CatalogGame<R>[]> {
    return new Task(async (execute) => {
      this.readsWhole("catalog()");
      return companyCatalog(this, this.maker(), toId(companyId), { ...options, ...execute });
    });
  }

  /**
   * The games a title from a store, a launcher or a list may be, best first, each with a score from
   * 0 to 1 and the title that matched.
   *
   * ```ts
   * const [best] = await igdb.games
   *   .select("name")
   *   .match({ name: "DARK SOULS™ III", platforms: ["PS4"], year: 2016 });
   * // { game: { id: 11133, name: "Dark Souls III" }, score: 1, title: "Dark Souls III", matched: "name" }
   * ```
   *
   * It is for the games IGDB does not link to a store id, such as many PlayStation and Xbox titles:
   * with an id, use `findByExternalIds()`. From a score of 0.9 on, the title is the game's; below, it
   * only looks like it. The title alone goes too, `match("Dark Souls III")`. Several games can then
   * have a high score: remakes and ports often share a name, which `platforms` and `year` tell apart.
   *
   * It looks in names, alternative names and localized titles. Trademark signs, punctuation,
   * spaces, accents and case do not count (kana keep their voicing marks: ガ is not カ), and "VII"
   * reads as "7". The title is also read without what a store adds to it (`"PS5 Version"`,
   * `"for Windows 10"`, `" - GOTY Edition"`), and a year in brackets counts as `year`: "DOOM (2016)".
   * Equal scores go to full games before DLCs and packs, to games before their editions, then to the
   * most rated.
   *
   * The query's fields and `where` apply to the candidates and its `limit` (5 by default) caps
   * them; `sort`, `search` and `offset` throw. One request, which other titles asked for at the same
   * time can share, and a second when no game scores 0.9. One more when the query selects other fields
   * than `name`, `game_type`, `version_parent`, `first_release_date`, `platforms` and
   * `total_rating_count`. A `where` that lists hundreds of ids, or reaches two relations away
   * (`g.involved_companies.company.country`), is checked by a request of its own after each.
   */
  match(input: string | MatchInput): Task<GameMatch<R>[]> {
    return new Task(async (execute) => {
      const { sort, search, offset } = this.state;
      if (sort || search !== undefined || offset !== undefined) {
        throw new QueryError(
          "match() ranks games by how well they match: remove sort(), search() and offset()",
        );
      }
      const platformIds = (names: string[], options: ExecuteOptions) =>
        idsNamed(this.runner, "platforms", names, options);
      const asked = typeof input === "string" ? { name: input } : input;
      return matchGames(this, this.maker(), asked, this.state.limit ?? 5, platformIds, execute);
    });
  }

  /** Builds the queries on other endpoints that `family()`, `series()`, `catalog()` and `match()` send. */
  private maker(): MakeQuery {
    return (endpoint, state) => new Query(this.runner, endpoint, state);
  }

  /** Throws when the query filters, sorts or pages: these methods read whole lists. */
  private readsWhole(method: string): void {
    const { where, search, sort, limit, offset } = this.state;
    if (where || search !== undefined || sort || limit !== undefined || offset !== undefined) {
      throw new QueryError(
        `${method} uses the query's fields only: remove where(), search(), sort(), limit() and offset()`,
      );
    }
  }
}

/**
 * A query on an endpoint whose rows point to games (`release_dates`, `websites`, `characters`,
 * `game_time_to_beats`…): a `Query` with `findByGames()`.
 */
export class GameLinkedQuery<N extends GameLinkedEndpoint, R = { id: number }> extends Query<N, R> {
  /**
   * The rows that point to each of these games, such as their `release_dates`, `websites`,
   * `game_time_to_beats` or `characters`, as a map from game id to rows.
   *
   * ```ts
   * const dates = await igdb.release_dates
   *   .select("date", "platform.name")
   *   .findByGames([1942, 1020]);
   * dates.get(1942)?.[0];
   * // { id: 974206, date: 1611792000, platform: { id: 130, name: "Nintendo Switch" } }
   * ```
   *
   * Every row comes back, not just 10, and every game is in the map, with an empty array when
   * nothing points to it. The query's fields and `where` apply to the rows, its `sort` and `limit`
   * to each game's rows: `select("human").sort("date").limit(1)` gives each game's first release
   * date.
   *
   * It follows the field `game` (or `game_id`) of the rows, or their array `games`. A row that
   * points to several of the games is under each of them. Ids are split by 500 and every page of
   * 500 rows is read, sent together in multiqueries. The sort field need not be selected.
   *
   * `covers.findByGames()` gives the main cover and the alternative, square and historical ones,
   * which `image_type` tells apart. The covers of a region belong to a localized title, not to the
   * game: read them with `localizedCover()`.
   */
  findByGames(gameIds: readonly number[]): Task<Map<number, R[]>> {
    return new Task((execute) => findByGames<R>(this as never, gameIds, execute));
  }
}

/**
 * The query type of an endpoint: `GamesQuery` for `games`, `GameLinkedQuery` for the endpoints whose
 * rows point to games, `Query` for the others. Each has only the methods that work on its endpoint.
 */
export type QueryOf<N extends EndpointName, R = { id: number }> = N extends "games"
  ? GamesQuery<R>
  : N extends GameLinkedEndpoint
    ? GameLinkedQuery<N, R>
    : Query<N, R>;

/** Result of `first()` / `findById()`. */
export class Single<R> extends Executable<R | null> {
  /** @internal */
  constructor(
    protected readonly runner: QueryRunner,
    private readonly request: QueryRequest,
  ) {
    super();
  }
  toRequest(): QueryRequest {
    return this.request;
  }
  parse(response: RawResponse): R | null {
    return ((response.data as R[])[0] ?? null) as R | null;
  }
}

/** Result of `firstOrThrow()` / `findByIdOrThrow()`. */
export class SingleOrThrow<R> extends Executable<R> {
  /** @internal */
  constructor(
    protected readonly runner: QueryRunner,
    private readonly request: QueryRequest,
    private readonly notFound: string,
  ) {
    super();
  }
  toRequest(): QueryRequest {
    return this.request;
  }
  parse(response: RawResponse): R {
    const item = (response.data as R[])[0];
    if (item === undefined) {
      throw new NotFoundError(this.notFound, { endpoint: this.request.endpoint, query: this.request.body });
    }
    return item;
  }
}

/** Result of `count()`. */
export class Count extends Executable<number> {
  /** @internal */
  constructor(
    protected readonly runner: QueryRunner,
    private readonly request: QueryRequest,
  ) {
    super();
  }
  toRequest(): QueryRequest {
    return this.request;
  }
  parse(response: RawResponse): number {
    return (response.data as { count: number }).count;
  }
}

/**
 * A page of `withCount()`: its rows, the number of matches, and where the page stands among them,
 * so a list can say "21–40 of 1,234" and whether a next page exists without recomputing it.
 */
export interface CountedPage<R> {
  /** The rows of this page. */
  data: R[];
  /** Matches in all, from IGDB's `x-count` header; approximate with `search`. */
  total: number;
  /** The query's `offset`: the rows before this page. */
  offset: number;
  /** The query's `limit`: the page size asked for. */
  limit: number;
  /**
   * True when matches come after this page: `offset + limit < total`. Read it rather than count the
   * rows: with `search`, IGDB leaves a page a few rows short before the last one.
   */
  hasMore: boolean;
}

/** Result of `withCount()`. */
export class WithCount<R> extends Executable<CountedPage<R>> {
  /** @internal */
  constructor(
    protected readonly runner: QueryRunner,
    private readonly request: QueryRequest,
    private readonly offset = 0,
    private readonly limit = 10,
  ) {
    super();
  }
  toRequest(): QueryRequest {
    return this.request;
  }
  override async execute(options?: ExecuteOptions): Promise<CountedPage<R>> {
    // The total comes from a response header that multiquery does not carry: never batch.
    return this.parse(await this.runner.run(this.request, { ...options, batch: false }));
  }
  parse(response: RawResponse): CountedPage<R> {
    const data = response.data as R[];
    const total = response.total ?? data.length;
    const { offset, limit } = this;
    return { data, total, offset, limit, hasMore: offset + limit < total };
  }
}

/** A row `sync()` read, and its position among the matches in id order. */
interface SyncAnchor {
  id: number;
  position: number;
}

/** A page of `sync()`: `size` matches from position `start`, asked for as the rows after `anchor`. */
interface SyncSegment<R> {
  anchor: SyncAnchor;
  start: number;
  size: number;
  /** A half of a page IGDB found too heavy. */
  split?: boolean | undefined;
  /** The rows, once read. */
  rows?: R[] | undefined;
  /** The read in progress. */
  reading?: Promise<void> | undefined;
  failed?: { error: unknown } | undefined;
}

/** @internal */
export function toId(id: number): number {
  if (!Number.isSafeInteger(id) || id < 0) throw new QueryError(`Invalid id: ${shown(id)}`);
  return id;
}

/** @internal Checks the list of ids that `method` takes, and keeps each one once. */
export function toIds(ids: readonly number[], method: string): number[] {
  if (!Array.isArray(ids)) throw new QueryError(`${method} takes a list of ids, got ${shown(ids)}`);
  return [...new Set(ids.map(toId))];
}

/** @internal */
export function endpointEntity(endpoint: EndpointName): string {
  return endpoints[endpoint].entity;
}
