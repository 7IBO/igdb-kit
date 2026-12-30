import { Batcher, type BatcherOptions, cutAfter } from "./batch/batcher";
import { type CacheStore, cacheKey, memoryCache, parseResponse, readCache, serializeResponse } from "./cache";
import type { TokenStore } from "./core/auth";
import { QueryError } from "./core/errors";
import { type Limiter, LocalLimiter, type LocalLimiterOptions, sharedLimiter } from "./core/limiter";
import {
  ATTEMPT_TIMEOUT_MS,
  blocksOf,
  ONE_FOUND,
  ONE_ROW,
  reportRequest,
  Transport,
  type TransportHooks,
} from "./core/transport";
import { isAnswer } from "./core/util";
import { type EndpointName, endpoints, type Game } from "./generated/schema";
import type { LabelDictionary } from "./i18n/types";
import type { Expanded, IdKeys } from "./links/expand";
import { gameLink } from "./links/link-fields";
import { type NoGameFields, View, type ViewLinks } from "./links/view";
import type { Wait } from "./query/part-file";
import { later, laterPages, type Parts } from "./query/parts";
import type { PopularitySnapshotOptions, PopularitySnapshotRow } from "./query/popularity";
import {
  Executable,
  type ExecuteOptions,
  GameLinkedQuery,
  GamesQuery,
  MAX_BODY_BYTES,
  MAX_LIMIT,
  Query,
  type QueryOf,
  type QueryRequest,
  type QueryRunner,
  type RawResponse,
} from "./query/query";
import type { SearchAll, SearchAllOptions } from "./query/search-all";
import { asAsked } from "./query/shape";
import { Task } from "./query/task";
import type { FieldPath, SelectResult } from "./query/types";
import type { WebhookRequest, Webhooks } from "./webhooks/api";

/** The functions of the `hooks` option. */
export type ClientHooks = TransportHooks & {
  /** The client got a new token, which expires at `expiresAt`, in milliseconds. */
  onTokenRefresh?: (info: { expiresAt: number }) => void;
};

interface CommonClientOptions extends BatcherOptions {
  /**
   * Keeps the requests under IGDB's limits: 4 per second, 8 at once. Default: one limiter for all
   * the clients of the process with the same client id (or proxy URL), and one per client on
   * Cloudflare Workers. Pass options to change its numbers, or `redisLimiter()` from
   * `igdb-kit/redis` to share it between processes: on Workers, create it inside the request.
   */
  limiter?: Limiter | LocalLimiterOptions | undefined;
  /**
   * How long a request is retried after a 429, a 5xx or a network error, from IGDB or from Twitch
   * for its token, counted from its first failure; time waiting for a request slot does not count.
   * A filter written as a text is refused sooner, once IGDB has failed on it six times in a row, for
   * a third of this time, 30 seconds at most, and answered others in between. Through `proxyUrl`,
   * what the client of the server has given up on is not retried.
   * @defaultValue `30_000`
   */
  retryTimeoutMs?: number | undefined;
  /**
   * Timeout of one HTTP attempt, reading the response included. IGDB can work on a query for half a
   * minute before it gives up, and a large answer takes time to read: the default leaves room for
   * both. When nothing answers at all, a request fails after about 90 s with the default, or 45
   * through `proxyUrl`, where an attempt that gets no answer in time is not sent again. Twitch has
   * 10 s at most to give a token.
   * @defaultValue `45_000`
   */
  attemptTimeoutMs?: number | undefined;
  /**
   * The `fetch` to send requests with, or a function called like it. Default: the global one. It asks
   * for the token too: in Next.js, one that calls the global `fetch` leaves it in `.next/cache`.
   */
  fetch?:
    | { fetch(input: string | URL | Request, init?: RequestInit): Promise<Response> }["fetch"]
    | undefined;
  /**
   * Functions called as requests go, for logs, metrics and alerts: `onRequest`, `onRetry`,
   * `onRateLimited`, `onAuthError` and `onTokenRefresh`.
   */
  hooks?: ClientHooks | undefined;
  /**
   * Where the answers of `cache()` are kept. Default: in memory, per client. `redisCache()` from
   * `igdb-kit/redis` shares them between processes. A store that fails, takes more than a second to
   * read or holds something unreadable never fails a query.
   */
  cache?: CacheStore | undefined;
  /**
   * Caches every query for this long, except one that says otherwise: `cache(60_000)`, or
   * `cache(false)` to ask IGDB. Default: only the queries that call `cache()`.
   */
  cacheTtlMs?: number | undefined;
  /**
   * Dictionaries of `igdb-kit/i18n` whose words `named()` then knows too: with `labels: [fr]`,
   * `g.genres.named("Jeu de rôle")` filters on the RPG genre, with no request more. IGDB's English
   * names match without them: `en` adds the spellings igdb-kit fixes.
   */
  labels?: readonly LabelDictionary[] | undefined;
}

/** A client that calls IGDB with your Twitch credentials. Server side only. */
export interface IGDBServerClientOptions extends CommonClientOptions {
  /** Your Twitch application's client id. */
  clientId: string;
  /** Its client secret, which gets the token and renews it. On a server only. */
  clientSecret?: string | undefined;
  /** A token you manage yourself, instead of `clientSecret`. Never renewed. */
  accessToken?: string | undefined;
  /**
   * Where the token is kept. Default: in memory. `redisTokenStore()` from `igdb-kit/redis` shares
   * one between processes. The token is asked once for all the requests that wait for it, and
   * renewed before it expires or after a 401, whose request is then sent again once.
   */
  tokenStore?: TokenStore | undefined;
  /** IGDB's address. @defaultValue `"https://api.igdb.com/v4"` */
  baseUrl?: string | undefined;
  /**
   * Allow running in a browser. Your client secret would be exposed: use `proxyUrl` instead.
   * @defaultValue `false`
   */
  dangerouslyAllowBrowser?: boolean | undefined;
  proxyUrl?: undefined;
}

/**
 * A client that sends its queries to your own proxy (see `igdb-kit/proxy`), which holds the
 * credentials. Works in the browser, where `igdb-kit/browser` makes it with less code to start.
 */
export interface IGDBProxyClientOptions extends CommonClientOptions {
  /**
   * In a browser, instead of `clientId` and `clientSecret`: the URL of your proxy, made with
   * `igdbProxy()`, absolute or relative to the page (`/api/igdb`). A page starts with less code when
   * it imports `createIGDB()` from `igdb-kit/browser`. On a server, which has no page, a relative one
   * fails at the first query.
   */
  proxyUrl: string;
  clientId?: undefined;
  clientSecret?: undefined;
  accessToken?: undefined;
}

export type IGDBClientOptions = IGDBServerClientOptions | IGDBProxyClientOptions;

/** What `batch()` runs: a query, a view or a task, anything awaited that takes request options. */
// biome-ignore lint/suspicious/noExplicitAny: any result type is accepted.
type Batchable = PromiseLike<any> & { execute(options?: ExecuteOptions): Promise<any> };
type BatchInput = Record<string, Batchable>;
export type BatchResult<T extends BatchInput> = { [K in keyof T]: Awaited<T[K]> };

/**
 * The client: one query per endpoint (`igdb.games`, `igdb.platforms`…), typed by `QueryOf` so that
 * each has only the methods that work on it, and the methods below.
 */
export type IGDBClient = { readonly [K in EndpointName]: QueryOf<K> } & {
  /**
   * Runs several queries, views and tasks together, and returns each result under its key with its
   * own type.
   *
   * ```ts
   * const { game, total } = await igdb.batch({
   *   game: igdb.games.select("name").findById(1942),
   *   total: igdb.games.where((g) => g.rating.gte(90)).count(),
   * });
   * game; // { id: 1942, name: "The Witcher 3: Wild Hunt" }
   * total; // over 1,200
   * ```
   *
   * Requests sent at the same time go as few multiqueries as possible, 10 queries in each: single
   * queries take one, and tasks such as `findByIds()` or `popular()` share theirs. It works even
   * when `autoBatch` is off. When `multiquery` is false, or a proxy refused a multiquery, every
   * query goes alone.
   */
  batch<T extends BatchInput>(queries: T, options?: Omit<ExecuteOptions, "batch">): Promise<BatchResult<T>>;
  /**
   * Searches games, characters, collections, platforms and themes at once, and returns typed hits,
   * told apart by `kind`.
   *
   * ```ts
   * const hits = await igdb.searchAll("zelda", {
   *   limit: 5,
   *   select: { game: ["cover.image_id"] },
   * });
   * hits[0];
   * // { kind: "character", id: 14390, name: "Zelda", matched: "name", character: { … } }
   * ```
   *
   * Made for a search box: it finds a word being typed ("cyberpu"), one without its accents
   * ("pokemon"), a number either way ("gta 5", "witcher3"), a title in another language and a short
   * name ("tlou 2"). What answers best and is best known comes first, where IGDB returns the rows
   * added last. A typo finds nothing, nor does a French "d'" or "l'" without its apostrophe ("jeanne
   * darc"). Mods, DLCs, bundles and editions are left out of the games by default, expansions stay.
   *
   * One request, a multiquery that other queries sent at once share. One more asks IGDB's own index
   * when no single name holds every word ("zelda botw"). One more reads the hits alone when the
   * selection is heavy (a `*`, the games of a series, or fields that cross more than five relations in
   * all, two for `involved_companies.company.name`) or when `where.game` reaches two relations away.
   * Without multiqueries, the games take four or five requests and each other kind one. An empty term
   * gives `[]` without a request.
   */
  searchAll: SearchAll;
  /** Registers, lists and removes your app's webhooks. */
  webhooks: Webhooks;
  /**
   * Today's PopScore rows, one ranked array per type, for a history of your own: IGDB keeps only
   * the latest value of each game and type.
   *
   * ```ts
   * const playing = { types: PopularityType.IGDBPlaying, limit: 100 };
   * for await (const rows of igdb.popularitySnapshot(playing)) {
   *   await db.saveRanking(rows); // 100 rows of one type, the first of rank 1
   * }
   * ```
   *
   * `limit` reads only the most popular rows of each type, 500 per request. Without it every row is
   * read: about 700,000, in some 145 multiqueries and 40 s at the default rate limit, with three
   * types at most held in memory. It runs at `background` priority, so interactive queries pass
   * first.
   *
   * A type IGDB returns no rows for is left out. Each type has its own schedule: Steam's peak
   * players and reviews had not been computed again since 25 November when checked on 23 December
   * 2026.
   */
  popularitySnapshot(
    options?: PopularitySnapshotOptions,
  ): AsyncGenerator<PopularitySnapshotRow[], void, undefined>;
  /**
   * Sends a raw Apicalypse body to a path (`games`, `games/count`, `multiquery`). With `withCount:
   * true`, returns `{ data, total }`: `total` is IGDB's `x-count` header, the matches of the `where`
   * whatever the `limit` (approximate with `search`), and `null` when IGDB sends none, as for a
   * count or a multiquery.
   *
   * ```ts
   * await igdb.raw("games", "fields name; where id = 1942;");
   * // [{ id: 1942, name: "The Witcher 3: Wild Hunt" }]
   * ```
   */
  raw<T = unknown>(
    path: string,
    body: string,
    options: ExecuteOptions & {
      /** Also reads `x-count`, the number of matches. */
      withCount: true;
    },
  ): Promise<{
    /** What IGDB answered. */
    data: T;
    /** The number of matches, or null when IGDB does not say it. */
    total: number | null;
  }>;
  raw<T = unknown>(
    path: string,
    body: string,
    options?: ExecuteOptions & { withCount?: false | undefined },
  ): Promise<T>;
  raw<T = unknown>(
    path: string,
    body: string,
    options?: ExecuteOptions & { withCount?: boolean | undefined },
  ): Promise<T | { data: T; total: number | null }>;
  /**
   * Defines games with data from other endpoints attached, each under its key: time to beat,
   * characters, release dates, websites… (any endpoint that points to games, see `findByGames()`).
   *
   * ```ts
   * const gamePage = igdb.defineView("games", {
   *   select: ["name", "cover.image_id"],
   *   with: {
   *     timeToBeat: igdb.game_time_to_beats.select("normally", "completely"),
   *     characters: igdb.characters.select("name", "mug_shot.image_id"),
   *   },
   * });
   * await gamePage.findById(1942); // one multiquery
   * await gamePage.where((g) => g.rating.gte(90)).limit(20); // the games, then all their rows
   * ```
   *
   * A view reads like a query and sends nothing before `await`: `where`, `search`, `sort`, `limit`
   * and `offset`, then `first()`, `findById()`, `findByIds()`, `count()`, `withCount()` or
   * `iterate()`. By id, the games and their rows leave together, in one multiquery for a game with
   * six keys. A list needs the ids of its games first, so it takes a second round.
   *
   * A key cannot have the name of a field of games: name the rows of `collection_memberships`
   * `memberships`, not `collections`. A query whose rows point to games by another field than `game`
   * says which with `linkedBy()`.
   */
  defineView<P extends string = never, W extends ViewLinks = Record<never, never>>(
    endpoint: "games",
    definition: {
      /** The games' own fields, as in `select()`. */
      select?: readonly FieldPath<Game, P>[];
      /** What to attach to each game: a query per key, which finds the rows that point to it. */
      with?: W & NoGameFields;
    },
  ): View<SelectResult<Game, P>, W>;
  /**
   * Replaces the ids under `key` in each row by the rows `target` returns, in one batched call.
   *
   * ```ts
   * // From your own database:
   * const rows = [{ title: "The Witcher 3", platforms: [48, 6] }];
   * const [witcher] = await igdb.expand(
   *   rows,
   *   "platforms",
   *   igdb.platforms.select("name"),
   * );
   * witcher?.platforms[0]; // { id: 48, name: "PlayStation 4" }
   * ```
   *
   * Reference endpoints (platforms, genres, themes, languages…) are read whole and cached for a day,
   * so they usually cost nothing. The rows can be your own, from a database: only the ids under
   * `key` are read.
   *
   * A row that several others point to is the same object in each, and an id IGDB deleted is
   * dropped. A key IGDB fills with values, not ids (`tags`, `hypes`, `first_release_date`), is refused.
   * For a reference endpoint, `cache(ttlMs)` on `target` changes the day, and `cache(false)` reads
   * by id.
   */
  expand<T extends object, K extends IdKeys<T>, N extends EndpointName, E>(
    rows: readonly T[],
    key: K,
    target: Query<N, E>,
  ): Task<Expanded<T, K, E>[]>;
};

/** Sends a query as is, without batching, through the cache. Used by `igdb-kit/proxy`. */
export type Forward = (
  path: string,
  body: string,
  options: { cacheTtlMs?: number | undefined; signal?: AbortSignal | undefined },
) => Promise<RawResponse>;
/** In the global symbol registry so the proxy finds it whichever build (ESM or CJS) made the client. */
export const forwardKey: unique symbol = Symbol.for("igdb-kit.forward");

/** @internal The client, whose methods of `Parts` are here (`part`) or have to be downloaded (`load`). */
export function makeClient(
  options: IGDBClientOptions,
  transport: Transport,
  code: Pick<QueryRunner, "part"> & {
    load<K extends keyof Parts>(name: K, wait: Wait): Promise<Parts[K]>;
  },
): IGDBClient {
  const batcher = new Batcher(
    (path, body, sendOptions) => transport.send(path, body, sendOptions),
    {
      ...options,
      // igdbProxy refuses bodies above its maxBodyBytes, 16,384 by default.
      maxBodyBytes: options.maxBodyBytes ?? (options.proxyUrl === undefined ? MAX_BODY_BYTES : 16_384),
    },
    transport.firewall,
  );
  const pageBytes = options.maxBatchBytes ?? 4_000_000;
  let cache = options.cache;
  const cached = async (
    path: string,
    body: string,
    ttlMs: number,
    signal: AbortSignal | undefined,
    send: () => Promise<RawResponse>,
    read = (response: RawResponse) => response,
  ): Promise<RawResponse> => {
    if (ttlMs <= 0) return send();
    cache ??= memoryCache();
    const store = cache;
    const key = await batcher.hold(cacheKey(path, body));
    const hit = await readCache(store, key, signal);
    // A value that holds no answer of IGDB's is a miss, and the answer replaces it.
    const response = hit ? parseResponse(hit) : undefined;
    if (hit && response && isAnswer(path, response.data)) {
      reportRequest(options.hooks, {
        path,
        method: "POST",
        status: 200,
        durationMs: 0,
        bytes: response.bytes ?? new TextEncoder().encode(hit).length,
        attempt: 1,
        blocks: blocksOf(path, body),
        cached: true,
      });
      return read(response);
    }
    const sent = await send();
    if (!isAnswer(path, sent.data)) return sent;
    // Not awaited: a slow store must not hold the answer back.
    Promise.resolve()
      .then(() => store.set(key, serializeResponse(sent), ttlMs))
      .catch(() => {});
    return sent;
  };
  const runner: QueryRunner = {
    labels: options.labels,
    run: async (request: QueryRequest, runOptions?: ExecuteOptions): Promise<RawResponse> => {
      await transport.answered();
      let sent = request;
      // Company names (`developedBy("FromSoftware")`) become ids first: their cache and batch keys are the ids.
      if (request.lookups?.length) {
        const { resolveLookups } =
          runner.part("lookups") ?? (await runner.load("lookups", runOptions?.signal));
        sent = await resolveLookups(request, runner, runOptions);
      }
      const asked = (response: RawResponse) => {
        if (sent.kind === "list") asAsked(response.data, sent.fields);
        return response;
      };
      // On its way to the cache, which `igdbProxy` and the MCP server read as it is. On its way back too:
      // they write there what IGDB answered, as an older igdb-kit did.
      return cached(
        sent.path,
        sent.body,
        sent.cacheTtlMs ?? options.cacheTtlMs ?? 0,
        runOptions?.signal,
        async () => asked(await batcher.run(sent, runOptions)),
        asked,
      );
    },
    pageSize: (endpoint, fields) => {
      const rowBytes = batcher.sizes.rowBytes(endpoint, fields);
      const rows = Math.max(1, Math.min(MAX_LIMIT, Math.floor(pageBytes / rowBytes)));
      return { rows, bytes: rows * rowBytes, maxBytes: pageBytes };
    },
    part: code.part,
    load: (name, signal) =>
      code.load(name, {
        signal,
        timeoutMs: options.attemptTimeoutMs ?? ATTEMPT_TIMEOUT_MS,
        hold: (work) => batcher.hold(work),
      }),
  };

  const client: Record<string, unknown> = {
    batch: async (queries: BatchInput, batchOptions?: ExecuteOptions) => {
      const asked = Object.entries(queries);
      // Before any leaves: one that was refused rejects the batch, and the answers of the others are lost.
      // What the caller made by hand can have a check() that means something else.
      for (const [, query] of asked) {
        if (query instanceof Executable || query instanceof Task || query instanceof View) query.check();
      }
      const results = await Promise.all(
        asked.map(([, query]) => query.execute({ ...batchOptions, batch: true })),
      );
      return Object.fromEntries(asked.map(([key], i) => [key, results[i]]));
    },
    searchAll: (term: string, searchOptions?: SearchAllOptions) =>
      later(runner, "searchAll", [term, searchOptions], ({ searchAll }, execute, term, options) =>
        searchAll(client as unknown as IGDBClient, runner, term, options, execute),
      ),
    webhooks: webhooksOf(runner, async (method, path, body, requestOptions) => {
      await transport.answered();
      return transport.request(
        method,
        path,
        { body, contentType: body === undefined ? undefined : "application/x-www-form-urlencoded" },
        requestOptions,
      );
    }),
    popularitySnapshot: (snapshotOptions: PopularitySnapshotOptions = {}) =>
      laterPages(
        runner,
        "popularity",
        snapshotOptions.signal,
        [snapshotOptions.types, snapshotOptions],
        ({ popularitySnapshot }, types, options) => popularitySnapshot(runner, types, options),
      ),
    raw: async (
      path: string,
      body: string,
      rawOptions: ExecuteOptions & { withCount?: boolean | undefined } = {},
    ) => {
      const { withCount, ...runOptions } = rawOptions;
      await transport.answered();
      const response = await transport.send(path, body, runOptions);
      return withCount ? { data: response.data, total: response.total ?? null } : response.data;
    },
    defineView: (endpoint: string, definition: { select?: readonly string[]; with?: ViewLinks }) => {
      if (endpoint !== "games") throw new QueryError(`Views are defined on games, not ${endpoint}`);
      const games = (client.games as GamesQuery).select(...((definition.select ?? []) as never[]));
      return new View(games.checked(), definition.with ?? {});
    },
    expand: (rows: readonly object[], key: never, target: never) =>
      later(
        runner,
        "expand",
        [rows, key, target],
        ({ expand }, execute, rows, key, target) => expand(rows, key, target, execute),
        () => (target as Query<EndpointName>).checked(),
      ),
    [forwardKey]: ((path, body, { cacheTtlMs = 0, signal }) =>
      // One row is how the client of a browser asks whether IGDB is up: a cache would say it is.
      cached(path, body, body === ONE_ROW || body === ONE_FOUND ? 0 : cacheTtlMs, signal, () =>
        // The client of the browser sends a refused batch again in halves.
        transport.send(path, body, { signal, refusedAfter: cutAfter(path, body) }),
      )) satisfies Forward,
  };
  for (const endpoint of Object.keys(endpoints) as EndpointName[]) {
    client[endpoint] =
      endpoint === "games"
        ? new GamesQuery(runner, endpoint)
        : gameLink(endpoint) === undefined
          ? new Query(runner, endpoint)
          : new GameLinkedQuery(runner, endpoint as never);
  }
  return client as IGDBClient;
}

/** The webhooks API. A page, which seldom has a proxy for it, gets its code at the first call. */
function webhooksOf(runner: QueryRunner, request: WebhookRequest): Webhooks {
  const here = runner.part("webhooks");
  if (here) return new here.Webhooks(request);
  type Methods = Record<keyof Webhooks, (...args: unknown[]) => Promise<unknown>>;
  const method =
    (name: keyof Webhooks) =>
    (...args: unknown[]) =>
      later(runner, "webhooks", args, ({ Webhooks }, _, ...args) => {
        const webhooks: unknown = new Webhooks(request);
        return (webhooks as Methods)[name](...args);
      }).execute();
  const methods: Methods = {
    register: method("register"),
    ensure: method("ensure"),
    list: method("list"),
    get: method("get"),
    delete: method("delete"),
    test: method("test"),
  };
  return methods as unknown as Webhooks;
}

/** @internal */
export function proxyTransport(options: IGDBProxyClientOptions): Transport {
  return new Transport({
    limiter: limiterFor(`proxy:${options.proxyUrl}`, options.limiter),
    fetch: options.fetch,
    baseUrl: options.proxyUrl,
    retryTimeoutMs: options.retryTimeoutMs,
    attemptTimeoutMs: options.attemptTimeoutMs,
    hooks: options.hooks,
  });
}

/** @internal */
export function limiterFor(key: string, limiter: Limiter | LocalLimiterOptions | undefined): Limiter {
  if (limiter && "acquire" in limiter) return limiter;
  // Cloudflare Workers end a visitor's request that waits for a timer of another one's. They all have
  // `WebSocketPair`, but no `navigator` with an old compatibility date.
  if ("WebSocketPair" in globalThis) return new LocalLimiter(limiter);
  return sharedLimiter(key, limiter);
}
