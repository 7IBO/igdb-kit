import { IGDBError, type NetworkError, PayloadTooLargeError, QueryError, TierError } from "../core/errors";
import { type HalvablePage, PageTimeoutError } from "../core/fault";
import { byFirewall, type Firewall, hasSign, isOdd } from "../core/firewall";
import type { Priority } from "../core/limiter";
import type { SendOptions } from "../core/transport";
import { chunk, isAnswer, LIMIT_REFUSED, MULTIQUERY_REFUSED, TOO_LONG } from "../core/util";
import type { EndpointName } from "../generated/schema";
import {
  type ExecuteOptions,
  MAX_BODY_BYTES,
  MAX_LIMIT,
  type QueryRequest,
  type RawResponse,
  type RowsByIds,
  rowsFrom,
  tooHeavy,
} from "../query/query";

/** IGDB accepts at most 10 queries per multiquery. */
export const MAX_BLOCKS = 10;

/** IGDB refuses responses above 10 MB (413). */
const RESPONSE_CAP_BYTES = 10_000_000;

/** How many windows more a batch waits, at most, for the queries whose cache key or code is on its way. */
const LONGEST_WAIT = 5;

/**
 * Smallest page read again in halves when no answer came within `attemptTimeoutMs`, in the rows or
 * ids its caller halves. Below, a slow filter is more likely than heavy rows: each half would wait as
 * long, so the page is retried as it is.
 */
const TIMEOUT_HALVING_SIZE = 100;

/**
 * How many times in a row IGDB must fail on a multiquery before it is cut in halves: it fails on all
 * the queries for one that it cannot read. Each half is then cut at its first failure, and the query
 * left alone is judged as any other.
 */
const CUT_AFTER = 3;

export interface BatcherOptions {
  /**
   * Groups the queries started at the same time into multiqueries, 10 at most in each. Those for
   * rows by id (`findById()`, `findByIds()`) with the same fields and `where` become one query first.
   * A query IGDB refuses fails alone: its batch is cut to find it. Identical queries in flight are
   * sent once. `search()` and `withCount()` always go alone.
   * @defaultValue `true`
   */
  autoBatch?: boolean | undefined;
  /** How long to wait for more queries before sending a batch. @defaultValue `2` */
  batchWindowMs?: number | undefined;
  /**
   * Target size, in bytes, of one multiquery response and of the pages `findByIds()`, `iterate()`
   * and `sync()` read. IGDB rejects responses above 10 MB (413), after seconds spent building them. A
   * game with its media, companies, release dates and websites weighs about 20 KB: 4 MB hold about
   * 200 of them.
   * @defaultValue `4_000_000`
   */
  maxBatchBytes?: number | undefined;
  /**
   * Largest multiquery body, in bytes: a batch is cut before it. 32,000 is IGDB's limit. Through
   * `proxyUrl` the default is 16,384, as for the `maxBodyBytes` of `igdbProxy`: raise both together.
   * @defaultValue `32_000`
   */
  maxBodyBytes?: number | undefined;
  /**
   * Send queries together as multiqueries, automatically or through `batch()`. `false` sends every
   * query alone, for a proxy made with `igdbProxy({ multiquery: false })`; without it, the client
   * does so after the proxy's first refusal.
   * @defaultValue `true`
   */
  multiquery?: boolean | undefined;
}

export type Send = (path: string, body: string, options: SendOptions) => Promise<RawResponse>;

interface Entry {
  request: QueryRequest;
  priority: Priority;
  /** Aborts once every caller waiting on the query has aborted. */
  signal: AbortSignal;
  resolve: (response: RawResponse) => void;
  reject: (error: unknown) => void;
  estimate: number;
  /** Bytes the query adds to a multiquery body. */
  blockBytes: number;
}

/** A request that identical queries share. */
interface Shared {
  promise: Promise<RawResponse>;
  /** Cancels the request: aborted once every caller has aborted. */
  controller: AbortController;
  /** Callers waiting with a signal of their own. */
  waiting: number;
  /** A caller without a signal waits on it too: it is never cancelled. */
  pinned: boolean;
}

/**
 * Learns how many bytes one entity weighs for a given endpoint and field selection, so batches can
 * be sized by expected response size rather than by block count. Expansions (`cover.*`) are what
 * makes responses big: a game with every relation expanded weighs ~130 KB, with `name` only ~80 B.
 */
export class SizeEstimator {
  private readonly perEntity = new Map<string, number>();
  /** Selections whose weight comes from responses, not only from refusals. */
  private readonly measured = new Set<string>();

  private key(endpoint: EndpointName, fields: readonly string[]): string {
    return `${endpoint}|${[...fields].sort().join(",")}`;
  }

  estimate(request: QueryRequest): number {
    if (request.kind === "count") return 50;
    return 100 + request.limit * this.rowBytes(request.endpoint, request.fields);
  }

  /** Bytes one row of this selection weighs: learned from responses, else a pessimistic guess. */
  rowBytes(endpoint: EndpointName, fields: readonly string[]): number {
    return this.perEntity.get(this.key(endpoint, fields)) ?? this.guess(fields);
  }

  learn(request: QueryRequest, bytes: number, entities: number): void {
    if (entities === 0 || request.kind === "count") return;
    const key = this.key(request.endpoint, request.fields);
    const sample = bytes / entities;
    const previous = this.perEntity.get(key);
    this.perEntity.set(key, previous === undefined ? sample : previous * 0.7 + sample * 0.3);
    this.measured.add(key);
  }

  /**
   * IGDB refused the response of `request` as above 10 MB: a `limit` that should pass, from the weight
   * measured for this selection with some margin, else half the one refused, and a sentence saying so.
   */
  fitLimit(request: QueryRequest): { limit: number | undefined; text: string } | undefined {
    const rows = request.maxRows ?? request.limit;
    if (request.kind === "count" || rows === 0) return undefined;
    if (rows === 1) return { limit: undefined, text: "One row is above 10 MB: select fewer fields" };
    const key = this.key(request.endpoint, request.fields);
    // Each row weighs at least its share of the 10 MB.
    const floor = RESPONSE_CAP_BYTES / rows;
    const weight = this.measured.has(key) ? this.perEntity.get(key) : undefined;
    // iterate() refuses a search.
    const iterate = !request.hasSearch;
    if (weight === undefined) {
      const limit = Math.floor(rows / 2);
      return {
        limit,
        text: `Each row weighs more than ${kilobytes(floor)} KB: try limit(${limit})${iterate ? ", or iterate(), which sizes its pages itself" : ""}`,
      };
    }
    const rowBytes = Math.max(weight, floor);
    // Popular rows weigh more than the average: aim at 8 MB.
    const limit = Math.max(1, Math.min(rows - 1, Math.floor((RESPONSE_CAP_BYTES * 0.8) / rowBytes)));
    return {
      limit,
      text: `Rows of this selection weigh about ${kilobytes(rowBytes)} KB: limit(${limit}) should pass${iterate ? ", or iterate() reads them in pages it sizes itself" : ""}`,
    };
  }

  /** IGDB refused the response of `request` as above 10 MB: each row weighs at least its share. */
  learnTooLarge(request: QueryRequest): void {
    const rows = request.maxRows ?? request.limit;
    if (request.kind === "count" || rows === 0) return;
    const key = this.key(request.endpoint, request.fields);
    const floor = RESPONSE_CAP_BYTES / rows;
    this.perEntity.set(key, Math.max(this.perEntity.get(key) ?? 0, floor));
  }

  /** Pessimistic first guess, corrected after the first response. */
  private guess(fields: readonly string[]): number {
    if (fields.length === 0) return 20; // ids only
    let bytes = 0;
    for (const field of fields) {
      const depth = field.split(".").length - 1;
      const wildcard = field.endsWith("*");
      if (depth === 0) bytes += wildcard ? 4500 : 60;
      else bytes += (wildcard ? 3000 : 400) * depth;
    }
    return bytes;
  }
}

/**
 * Collects queries started within a short window and sends them as multiqueries, so 30 queries
 * written one by one cost 3 HTTP requests instead of 30. Also deduplicates identical queries in flight.
 *
 * IGDB fails a whole multiquery when one block is invalid (400, without naming it), when it cannot
 * run one (500) and when the response exceeds 10 MB (413). These, and a 403 for a block outside the
 * API tier, are handled by splitting the batch in two and retrying each half, so only the faulty query
 * rejects. A text that a firewall refuses (403) is looked for in the queries that could hold it alone.
 * When pages of igdb-kit's own make it too long to build, they fail, for their callers to read them in
 * halves, and the other blocks are sent again.
 * Queries using `search` are always sent alone: one search block makes IGDB return an empty multiquery.
 * Behind a proxy that refuses multiqueries, every query is sent alone.
 *
 * Queries for rows by id that differ by their ids alone become one, whose rows are handed back to
 * each: 60 `findById()` are one block, not 60.
 *
 * A request is cancelled once every caller waiting on it has aborted, and a multiquery once none of
 * its queries is wanted.
 */
export class Batcher {
  readonly sizes = new SizeEstimator();
  private readonly autoBatch: boolean;
  private readonly windowMs: number;
  private readonly maxBytes: number;
  private readonly maxBodyBytes: number;
  /** Turned off by the option, or by the first multiquery a proxy refuses. */
  private multiquery: boolean;
  /** Most rows of one query: a proxy can accept fewer than IGDB, and says so when it refuses one. */
  private maxRows = MAX_LIMIT;
  private pending: Entry[] = [];
  private readonly pendingByKey = new Map<string, Entry>();
  private readonly inflight = new Map<string, Shared>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** Queries about to join the batch, and the windows it has waited for them. */
  private held = 0;
  private waited = 0;

  constructor(
    private readonly transport: Send,
    options: BatcherOptions = {},
    private readonly firewall?: Firewall,
  ) {
    this.autoBatch = options.autoBatch ?? true;
    this.windowMs = options.batchWindowMs ?? 2;
    this.maxBytes = options.maxBatchBytes ?? 4_000_000;
    this.maxBodyBytes = options.maxBodyBytes ?? MAX_BODY_BYTES;
    this.multiquery = options.multiquery ?? true;
  }

  run(request: QueryRequest, options: ExecuteOptions = {}): Promise<RawResponse> {
    if (options.signal?.aborted) return Promise.reject(options.signal.reason);
    if (this.aboveMaxRows(request)) return this.inPages(request, options);
    const batchable = this.multiquery && (options.batch ?? this.autoBatch) && !request.hasSearch;
    const key = [batchable, request.written, request.path, request.body].join("\n");
    const pending = this.pendingByKey.get(key);
    if (pending && options.priority !== "background") pending.priority = "interactive";

    // Identical queries pending or in flight share one request.
    let shared = this.inflight.get(key);
    if (!shared) {
      const controller = new AbortController();
      const sendOptions = { priority: options.priority, signal: controller.signal };
      const promise = batchable ? this.enqueue(request, key, sendOptions) : this.direct(request, sendOptions);
      const created: Shared = { promise, controller, waiting: 0, pinned: false };
      this.inflight.set(key, created);
      const cleanup = () => {
        if (this.inflight.get(key) === created) this.inflight.delete(key);
      };
      promise.then(cleanup, cleanup);
      shared = created;
    }
    const answer = this.join(key, shared, options.signal);
    if (!request.inPages) return answer;
    return answer.catch((error) => {
      // A proxy has just said how many rows it accepts.
      if (limitRefused(error) === undefined || !this.aboveMaxRows(request)) throw error;
      return this.inPages(request, options);
    });
  }

  /** Sends a body, and learns from a refusal how many rows are accepted at once. */
  private async send(...sent: Parameters<Send>): Promise<RawResponse> {
    try {
      return await this.transport(...sent);
    } catch (error) {
      const accepted = limitRefused(error);
      if (accepted !== undefined) this.maxRows = Math.max(1, accepted);
      throw error;
    }
  }

  /** Whether the request is one of igdb-kit's own, for more rows than are accepted at once. */
  private aboveMaxRows(request: QueryRequest): boolean {
    return Boolean(request.inPages) && (request.maxRows ?? request.limit) > this.maxRows;
  }

  /** Once a `limit` was refused: fails the entries above it, which `run()` reads in pages, and gives the others. */
  private withinMaxRows(entries: readonly Entry[], error: unknown): Entry[] {
    return entries.filter((entry) => {
      const above = this.aboveMaxRows(entry.request);
      if (above) fail(entry, error);
      return !above;
    });
  }

  /**
   * The rows of such a query, read as many at a time as are accepted: by ids, all the pages together;
   * else the first page, then the others once it is full.
   */
  private async inPages(request: QueryRequest, options: ExecuteOptions): Promise<RawResponse> {
    const { byIds } = request;
    const size = this.maxRows;
    const read = async (page: QueryRequest) => {
      const { data, total } = await this.run(page, options);
      return { rows: data as unknown[], total };
    };
    if (byIds) {
      const pages = chunk(byIds.ids, size).map((ids) =>
        read({ ...byIds.request(ids), byIds: { ...byIds, ids } }),
      );
      return { data: (await Promise.all(pages)).flatMap(({ rows }) => rows) };
    }
    const wanted = request.maxRows ?? request.limit;
    const page = (start: number) => read(rowsFrom(request, start, Math.min(size, wanted - start)));
    const { rows, total } = await page(0);
    if (rows.length < size) return { data: rows, total };
    const starts = Array.from({ length: Math.ceil(wanted / size) - 1 }, (_, i) => (i + 1) * size);
    const others = await Promise.all(starts.map(page));
    return { data: [...rows, ...others.flatMap(({ rows }) => rows)], total };
  }

  /** Waits for `work`, after which a query may join the batch: one that is due waits a little for it. */
  async hold<T>(work: Promise<T>): Promise<T> {
    this.held++;
    try {
      return await work;
    } finally {
      this.held--;
    }
  }

  /**
   * Waits on a shared request. A caller that aborts stops waiting at once, and the request is
   * cancelled when it was the last one waiting. The rows go to the first caller, a copy to each other:
   * a server answers several visitors at once, and one must not see what is written for another.
   */
  private join(key: string, shared: Shared, signal: AbortSignal | undefined): Promise<RawResponse> {
    const alone = !shared.pinned && shared.waiting === 0;
    const answer = alone
      ? shared.promise
      : shared.promise.then((response) => ({ ...response, data: copyOf(response.data) }));
    if (!signal) {
      shared.pinned = true;
      return answer;
    }
    shared.waiting++;
    return new Promise<RawResponse>((resolve, reject) => {
      const onAbort = () => {
        reject(signal.reason);
        if (--shared.waiting > 0 || shared.pinned) return;
        // An identical query started from now on sends its own request.
        if (this.inflight.get(key) === shared) this.inflight.delete(key);
        shared.controller.abort(signal.reason);
      };
      signal.addEventListener("abort", onAbort, { once: true });
      answer.then(
        (value) => {
          signal.removeEventListener("abort", onAbort);
          resolve(value);
        },
        (error) => {
          signal.removeEventListener("abort", onAbort);
          reject(error);
        },
      );
    });
  }

  private enqueue(
    request: QueryRequest,
    key: string,
    options: { priority?: Priority | undefined; signal: AbortSignal },
  ): Promise<RawResponse> {
    return new Promise<RawResponse>((resolve, reject) => {
      const entry: Entry = {
        request,
        priority: options.priority ?? "interactive",
        signal: options.signal,
        resolve,
        reject,
        estimate: this.sizes.estimate(request),
        blockBytes: blockBytes(request),
      };
      this.pendingByKey.set(key, entry);
      this.pending.push(entry);
      // Cancelled before the batch is sent: it leaves the batch.
      options.signal.addEventListener(
        "abort",
        () => {
          reject(options.signal.reason);
          if (this.pendingByKey.get(key) !== entry) return;
          this.pendingByKey.delete(key);
          this.pending = this.pending.filter((pending) => pending !== entry);
        },
        { once: true },
      );
      this.timer ??= setTimeout(() => this.due(), this.windowMs);
    });
  }

  /** The window is over. */
  private due(): void {
    if (this.held > 0 && this.waited < LONGEST_WAIT) {
      this.waited++;
      this.timer = setTimeout(() => this.due(), this.windowMs);
    } else this.flush();
  }

  /** Sends what is pending now. */
  flush(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.waited = 0;
    const entries = this.pending;
    this.pending = [];
    this.pendingByKey.clear();
    this.sendAll(entries);
  }

  /** `alone`: which of these go alone. */
  private sendAll(entries: Entry[], alone = (body: string) => this.firewall?.apart(body)): void {
    const apart = new Set(entries.filter((entry) => alone(entry.request.body)));
    let groups: Entry[][];
    try {
      groups = this.group(this.joinByIds(entries.filter((entry) => !apart.has(entry))));
    } catch (error) {
      // A timer calls this: what it threw would stop the process and leave the queries pending.
      for (const entry of entries) fail(entry, error);
      return;
    }
    for (const group of groups) this.start(group);
    for (const entry of apart) this.start([entry]);
  }

  private start(group: Entry[]): void {
    // Whatever goes wrong reading the answer rejects the group's queries rather than leave them pending.
    this.sendGroup(group).catch((error) => {
      for (const entry of group) fail(entry, error);
    });
  }

  /** These entries, with those for rows by id that differ by their ids alone made one. */
  private joinByIds(entries: Entry[]): Entry[] {
    const joined: Entry[] = [];
    const maxBody = Math.min(this.maxBodyBytes, MAX_BODY_BYTES);
    const alike = new Map<string, { entries: Entry[]; ids: Set<number>; body: number }>();
    for (const entry of entries) {
      const { byIds, endpoint, fields } = entry.request;
      if (byIds === undefined || entry.signal.aborted) {
        joined.push(entry);
        continue;
      }
      const rows = Math.min(this.maxRows, Math.floor(this.maxBytes / this.sizes.rowBytes(endpoint, fields)));
      const page = alike.get(byIds.like);
      if (page) {
        const fresh = byIds.ids.filter((id) => !page.ids.has(id));
        const body = fresh.reduce((bytes, id) => bytes + String(id).length + 1, page.body);
        if (page.ids.size + fresh.length <= rows && body <= maxBody) {
          page.entries.push(entry);
          for (const id of fresh) page.ids.add(id);
          page.body = body;
          continue;
        }
        joined.push(this.joinedEntry(page.entries));
      }
      // One id becomes a list, and `limit 1` can become `limit 500`: a few bytes more.
      alike.set(byIds.like, { entries: [entry], ids: new Set(byIds.ids), body: entry.blockBytes + 8 });
    }
    for (const page of alike.values()) joined.push(this.joinedEntry(page.entries));
    return joined;
  }

  /** One entry for the rows of all of these, which gives each its own. */
  private joinedEntry(entries: Entry[]): Entry {
    const [first] = entries as [Entry];
    if (entries.length === 1) return first;
    const idsOf = (entry: Entry) => (entry.request.byIds as RowsByIds).ids;
    const ids = [...new Set(entries.flatMap(idsOf))];
    const request = {
      ...(first.request.byIds as RowsByIds).request(ids),
      halvable: joinedSize(entries, ids.length),
    };
    return {
      request,
      priority: urgent(entries),
      signal: allAborted(entries.map((entry) => entry.signal)),
      estimate: this.sizes.estimate(request),
      blockBytes: blockBytes(request),
      resolve: ({ data }) => {
        const rows = new Map((data as { id: number }[]).map((row) => [row.id, row]));
        const given = new Set<number>();
        // Several can ask for one row: the first gets it, each other a copy.
        const own = (id: number) => {
          const row = rows.get(id);
          if (!row) return [];
          if (given.has(id)) return [copyOf(row)];
          given.add(id);
          return [row];
        };
        for (const entry of entries) settle(entry, { data: idsOf(entry).flatMap(own) });
      },
      reject: (error) => {
        if (limitRefused(error) !== undefined && ids.length > this.maxRows)
          this.sendAll(this.withinMaxRows(entries, error));
        else if (tooHeavy(error)) {
          // Too long to build: by ten, as a multiquery holds them. Above 10 MB: in halves.
          const byTen = error instanceof PageTimeoutError && entries.length > MAX_BLOCKS;
          const size = byTen ? MAX_BLOCKS : Math.ceil(entries.length / 2);
          for (const some of chunk(entries, size)) this.start([this.joinedEntry(some)]);
        } else for (const entry of entries) fail(entry, error);
      },
    };
  }

  private async direct(request: QueryRequest, options: ExecuteOptions): Promise<RawResponse> {
    let response: RawResponse;
    try {
      response = await this.send(request.path, request.body, {
        ...options,
        page: pageOf([request]),
        proven: request.proven || !request.written,
      });
    } catch (error) {
      if (error instanceof PayloadTooLargeError && error.message.startsWith("Response")) {
        const fit = this.sizes.fitLimit(request);
        this.sizes.learnTooLarge(request);
        if (fit) {
          const { status, details, query, endpoint } = error;
          throw new PayloadTooLargeError(`${error.message}. ${fit.text}`, {
            status,
            details,
            query,
            endpoint,
            cause: error,
            suggestedLimit: fit.limit,
          });
        }
      }
      throw error;
    }
    const { data, bytes } = response;
    if (!isAnswer(request.path, data)) {
      const expected = request.kind === "count" ? "count" : "list of rows";
      throw new IGDBError(
        `Response of ${request.path} is not a ${expected}: ${JSON.stringify(data).slice(0, 100)}`,
        { endpoint: request.path, query: request.body },
      );
    }
    if (bytes && Array.isArray(data)) this.sizes.learn(request, bytes, data.length);
    return response;
  }

  private async sendAlone(entry: Entry): Promise<void> {
    try {
      settle(entry, await this.direct(entry.request, { priority: entry.priority, signal: entry.signal }));
    } catch (error) {
      fail(entry, error);
    }
  }

  /**
   * Splits entries into groups of at most 10 blocks, `maxBatchBytes` of estimated response and
   * `maxBodyBytes` of multiquery body.
   */
  private group(entries: Entry[]): Entry[][] {
    const groups: Entry[][] = [];
    let current: Entry[] = [];
    let bytes = 0;
    let body = 0;
    // Biggest first, so large queries do not end up alone at the end of a batch of small ones.
    for (const entry of [...entries].sort((a, b) => b.estimate - a.estimate)) {
      const full =
        current.length >= MAX_BLOCKS ||
        bytes + entry.estimate > this.maxBytes ||
        body + entry.blockBytes > this.maxBodyBytes;
      if (current.length > 0 && full) {
        groups.push(current);
        current = [];
        bytes = 0;
        body = 0;
      }
      current.push(entry);
      bytes += entry.estimate;
      body += entry.blockBytes;
    }
    if (current.length > 0) groups.push(current);
    return groups;
  }

  /** `failing`: these queries are half of a multiquery that IGDB fails on each time. */
  private async sendGroup(entries: Entry[], failing = false): Promise<void> {
    // Queries every caller has aborted are not sent.
    const group = entries.filter((entry) => !entry.signal.aborted);
    if (group.length === 0) return;
    if (group.length === 1 || !this.multiquery) {
      await Promise.all(group.map((entry) => this.sendAlone(entry)));
      return;
    }
    const names = group.map((_, i) => `q${i}`);
    const body = group
      .map((entry, i) => `query ${entry.request.path} "${names[i]}" { ${entry.request.body} };`)
      .join("\n");
    let response: RawResponse;
    try {
      response = await this.send("multiquery", body, {
        priority: urgent(group),
        signal: allAborted(group.map((entry) => entry.signal)),
        page: pageOf(group.map((entry) => entry.request)),
        refusedAfter: failing ? 1 : CUT_AFTER,
        proven: group.every((entry) => entry.request.proven),
      });
    } catch (error) {
      if (multiqueryRefused(error)) {
        // From now on, every query goes alone.
        this.multiquery = false;
        await this.sendGroup(group);
        return;
      }
      if (error instanceof PageTimeoutError) {
        // Its callers read each page again in halves; the other blocks go again.
        const pages = group.filter((entry) => halved(entry.request, error));
        for (const entry of pages) fail(entry, error);
        await this.sendGroup(
          group.filter((entry) => !pages.includes(entry)),
          failing,
        );
        return;
      }
      if (limitRefused(error) !== undefined && group.some((entry) => this.aboveMaxRows(entry.request))) {
        await this.sendGroup(this.withinMaxRows(group, error), failing);
        return;
      }
      if (byFirewall(error) && group.some(({ request }) => isOdd(request.body))) {
        this.sendAll(group, isOdd);
        return;
      }
      const splittable =
        error instanceof PayloadTooLargeError ||
        error instanceof TierError ||
        (error instanceof QueryError && (error.status === 400 || error.status === 500 || byFirewall(error)));
      if (!splittable) {
        for (const entry of group) fail(entry, error);
        return;
      }
      failing ||= error.status === 500;
      let faulty = group;
      let others: Entry[] = [];
      if (byFirewall(error)) {
        // Of a text that nothing gives away, a sign is all that is known: the queries without any go again
        // together. The rest goes after everyone's, since someone may send such a text by the hundred.
        const signed = group.filter(({ request }) => hasSign(request.body));
        if (signed.length > 0) {
          faulty = signed;
          others = group.filter((entry) => !signed.includes(entry));
        }
        for (const entry of faulty) entry.priority = "background";
      }
      // Isolate the faulty block (400, 403, 500) or shrink the response (413): retry each half.
      const middle = Math.ceil(faulty.length / 2);
      const parts = [others, faulty.slice(0, middle), faulty.slice(middle)];
      await Promise.all(parts.map((part) => this.sendGroup(part, failing)));
      return;
    }

    if (!Array.isArray(response.data)) {
      // A proxy or a gateway answering with its own error, for example.
      const error = new IGDBError(
        `Multiquery response is not a list of blocks: ${JSON.stringify(response.data).slice(0, 100)}`,
        { endpoint: "multiquery", query: body },
      );
      for (const entry of group) fail(entry, error);
      return;
    }
    const blocks = new Map<string, { result?: unknown[]; count?: number }>();
    for (const block of response.data as ({ name?: unknown; result?: unknown[]; count?: number } | null)[]) {
      if (typeof block?.name === "string") blocks.set(block.name, block);
    }
    // Each block's share of the response, in characters, scaled to the bytes of the whole response.
    const lengths = new Map<string, number>();
    for (const [name, block] of blocks) {
      if (block.result?.length) lengths.set(name, JSON.stringify(block.result).length);
    }
    let characters = 0;
    for (const length of lengths.values()) characters += length;
    const bytesPerCharacter = response.bytes && characters ? Math.max(1, response.bytes / characters) : 1;
    group.forEach((entry, i) => {
      const block = blocks.get(names[i] as string);
      if (!block) {
        fail(entry, new IGDBError(`Multiquery response has no block for ${entry.request.path}`));
        return;
      }
      if (entry.request.kind === "count") {
        settle(entry, { data: { count: block.count ?? 0 } });
        return;
      }
      const result = block.result ?? [];
      const length = lengths.get(names[i] as string);
      if (length !== undefined) this.sizes.learn(entry.request, length * bytesPerCharacter, result.length);
      settle(entry, { data: result });
    });
  }
}

function kilobytes(bytes: number): number {
  return Math.round(bytes / 1000);
}

/** The 403 of a proxy made with `igdbProxy({ multiquery: false })`. */
function multiqueryRefused(error: unknown): boolean {
  return (
    error instanceof QueryError &&
    error.status === 403 &&
    error.details.some((detail) => detail.cause === MULTIQUERY_REFUSED)
  );
}

/** The most rows a proxy made with `igdbProxy({ maxLimit })` accepts, when it refused a query for that. */
function limitRefused(error: unknown): number | undefined {
  if (!(error instanceof QueryError) || error.status !== 400) return undefined;
  for (const { cause } of error.details) {
    const accepted = cause?.match(LIMIT_REFUSED)?.[1];
    if (accepted !== undefined) return Number(accepted);
  }
  return undefined;
}

function urgent(entries: readonly Entry[]): Priority {
  return entries.some((entry) => entry.priority === "interactive") ? "interactive" : "background";
}

/**
 * What `halvable` says of a list that joins these entries, `rows` in all. Above ten, more than a
 * multiquery of single rows holds, their number can be what takes too long, even below 100. Up to
 * ten, the list is only cut to reach a page among them, which its caller halves.
 */
function joinedSize(entries: readonly Entry[], rows: number): number | undefined {
  if (rows > MAX_BLOCKS) return Math.max(rows, TIMEOUT_HALVING_SIZE);
  return entries.some((entry) => entry.request.halvable !== undefined) ? rows : undefined;
}

/**
 * Whether the request is a page that its caller reads again in halves after this error: IGDB gave up
 * building it after 29 s, or no answer came in time.
 */
function halved({ halvable }: QueryRequest, error: NetworkError): boolean {
  if (halvable === undefined) return false;
  return error.timedOut ? halvable >= TIMEOUT_HALVING_SIZE : error.message.endsWith(TOO_LONG);
}

/**
 * @internal The same for a request that comes through a proxy: a batch of igdb-kit's, whose blocks it
 * names `q0`, `q1`… A multiquery written by hand has nobody to cut it: it is judged as a query.
 */
export function cutAfter(path: string, body: string): number | undefined {
  return path === "multiquery" && /^query \S+ "q0" \{/.test(body) ? CUT_AFTER : undefined;
}

/** What the transport needs to tell a page too heavy from an outage, when one of these is a page. */
function pageOf(requests: readonly QueryRequest[]): HalvablePage | undefined {
  const page = requests.find((request) => request.halvable !== undefined);
  return (
    page && {
      endpoint: page.endpoint,
      timedOut: (error) => requests.some((request) => halved(request, error)),
    }
  );
}

/** Bytes of `query <path> "q0" { <body> };` and its line break, as a block of a multiquery. */
function blockBytes(request: QueryRequest): number {
  return new TextEncoder().encode(request.body).length + request.path.length + 18;
}

/** A copy of what an answer holds. Faster than `structuredClone()`, which reads far more than JSON. */
function copyOf<T>(value: T): T {
  if (Array.isArray(value)) return value.map(copyOf) as T;
  if (typeof value !== "object" || value === null) return value;
  const copy = { ...value } as Record<string, unknown>;
  for (const key of Object.keys(copy)) if (typeof copy[key] === "object") copy[key] = copyOf(copy[key]);
  return copy as T;
}

function settle(entry: Entry, response: RawResponse): void {
  entry.resolve(response);
}

function fail(entry: Entry, error: unknown): void {
  entry.reject(error);
}

/** A signal that aborts once all of `signals` have: a multiquery goes on while one of its queries is wanted. */
function allAborted(signals: AbortSignal[]): AbortSignal {
  const controller = new AbortController();
  let left = signals.length;
  for (const signal of signals) {
    const onAbort = () => {
      if (--left === 0) controller.abort(signal.reason);
    };
    if (signal.aborted) onAbort();
    else signal.addEventListener("abort", onAbort, { once: true });
  }
  return controller.signal;
}
