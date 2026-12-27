import { describe, expect, test } from "bun:test";
import { type CacheStore, memoryCache, QueryError } from "../../src";
import { cacheKey } from "../../src/cache";
import { mockFetch, testClient } from "./helpers";

const games = () => mockFetch(() => Response.json([{ id: 1, name: "a" }]));

describe("cache", () => {
  test("cache() serves identical queries from the store", async () => {
    const mock = games();
    const igdb = testClient(mock.fetch);
    const query = igdb.games.select("name").limit(1).cache(60_000);
    expect(await query).toEqual([{ id: 1, name: "a" }]);
    expect(await query).toEqual([{ id: 1, name: "a" }]);
    expect(await igdb.games.select("name").limit(1).cache(60_000).first()).toEqual({ id: 1, name: "a" });
    expect(mock.calls).toHaveLength(1); // first() sends the same body as limit(1): same cache entry
  });

  test("a page opened over http, which has no crypto.subtle, keeps its answers too", async () => {
    Object.defineProperty(crypto, "subtle", { value: undefined, configurable: true });
    try {
      const mock = games();
      const igdb = testClient(mock.fetch);
      const query = igdb.games.select("name").cache(60_000);
      expect(await query).toEqual([{ id: 1, name: "a" }]);
      await query;
      expect(mock.calls).toHaveLength(1);
      await query.limit(3);
      await igdb.genres.select("name").cache(60_000);
      expect(mock.calls).toHaveLength(3);
    } finally {
      Reflect.deleteProperty(crypto, "subtle");
    }
    expect(crypto.subtle).toBeDefined();
  });

  test("queries without cache() are not cached", async () => {
    const mock = games();
    const igdb = testClient(mock.fetch);
    await igdb.games.select("name");
    await igdb.games.select("name");
    expect(mock.calls).toHaveLength(2);
  });

  test("cacheTtlMs caches everything, cache(false) opts out", async () => {
    const mock = games();
    const igdb = testClient(mock.fetch, { cacheTtlMs: 60_000 });
    await igdb.games.select("name");
    await igdb.games.select("name");
    expect(mock.calls).toHaveLength(1);
    await igdb.games.select("name").cache(false);
    expect(mock.calls).toHaveLength(2);
  });

  test("without a duration, an answer is kept a day", async () => {
    const kept: number[] = [];
    const cache: CacheStore = {
      get: async () => undefined,
      set: async (_, __, ttlMs) => void kept.push(ttlMs),
    };
    const igdb = testClient(games().fetch, { cache, cacheTtlMs: 60_000 });
    const genres = igdb.genres.select("name");
    const view = igdb.defineView("games", { select: ["name"], with: {} });
    const rows = [{ id: 10, genres: [1] }];
    await genres.cache();
    await view.cache();
    await igdb.expand(rows, "genres", genres);
    expect(kept.splice(0)).toEqual([86_400_000, 86_400_000, 86_400_000]);
    await genres.cache(1000);
    await view.cache(1000);
    await igdb.expand(rows, "genres", genres.cache(1000));
    expect(kept).toEqual([1000, 1000, 1000]);
  });

  test("withCount keeps its total from the cache", async () => {
    const mock = mockFetch(() => Response.json([{ id: 1 }], { headers: { "x-count": "99" } }));
    const igdb = testClient(mock.fetch);
    const query = igdb.games.limit(1).cache(60_000).withCount();
    const page = { data: [{ id: 1 }], total: 99, offset: 0, limit: 1, hasMore: true };
    expect(await query).toEqual(page);
    expect(await query).toEqual(page);
    expect(mock.calls).toHaveLength(1);
  });

  test("a failing store never fails the query", async () => {
    const broken: CacheStore = {
      get: () => Promise.reject(new Error("down")),
      set: () => Promise.reject(new Error("down")),
    };
    const mock = games();
    const igdb = testClient(mock.fetch, { cache: broken });
    expect(await igdb.games.select("name").cache(1000)).toEqual([{ id: 1, name: "a" }]);
  });

  test("a store that never answers holds back no query", async () => {
    const never = new Promise<never>(() => {});
    const mock = games();
    // A write that never ends: the answer comes anyway.
    const igdb = testClient(mock.fetch, { cache: { get: async () => undefined, set: () => never } });
    expect(await igdb.games.select("name").cache(1000)).toEqual([{ id: 1, name: "a" }]);
    // A read that never ends: a miss after a second, and the signal stops it.
    const stalled = testClient(mock.fetch, { cache: { get: () => never, set: async () => {} } });
    const started = Date.now();
    expect(await stalled.games.select("name").cache(1000)).toEqual([{ id: 1, name: "a" }]);
    expect(Date.now() - started).toBeGreaterThanOrEqual(990);
    expect(mock.calls).toHaveLength(2);
    const controller = new AbortController();
    const aborted = stalled.games.select("name").cache(1000).execute({ signal: controller.signal });
    controller.abort(new Error("stop"));
    await expect(aborted).rejects.toThrow("stop");
    expect(mock.calls).toHaveLength(2);
  });

  test("an unreadable cached value is a miss, replaced by the answer", async () => {
    for (const value of ['{"data":[{"id":19', "null", "{}", '{"data":{"message":"maintenance"}}']) {
      const store = memoryCache();
      const mock = games();
      const igdb = testClient(mock.fetch, { cache: store });
      const query = igdb.games.select("name").cache(60_000);
      const key = await cacheKey("games", query.toApicalypse());
      await store.set(key, value, 60_000);
      expect(await query).toEqual([{ id: 1, name: "a" }]);
      expect(mock.calls).toHaveLength(1);
      expect(JSON.parse((await store.get(key)) ?? "")).toMatchObject({ data: [{ id: 1, name: "a" }] });
    }
  });

  test("a store that throws instead of rejecting never fails the query", async () => {
    const throwing: CacheStore = {
      get: () => {
        throw new Error("down");
      },
      set: () => {
        throw new Error("down");
      },
    };
    const igdb = testClient(games().fetch, { cache: throwing });
    expect(await igdb.games.select("name").cache(1000)).toEqual([{ id: 1, name: "a" }]);
  });

  test("a count that is not one is an error, which cache() does not keep", async () => {
    let down = true;
    const mock = mockFetch(() => Response.json(down ? { message: "maintenance" } : { count: 3 }));
    const count = testClient(mock.fetch).games.cache(60_000).count();
    await expect(count.execute()).rejects.toThrow(
      'Response of games/count is not a count: {"message":"maintenance"}',
    );
    down = false;
    expect(await count).toBe(3);
    expect(await count).toBe(3);
    expect(mock.calls).toHaveLength(2);
  });

  test("cache() rejects invalid durations", () => {
    const igdb = testClient(games().fetch);
    expect(() => igdb.games.cache(0).toApicalypse()).toThrow(QueryError);
  });
});

describe("memoryCache", () => {
  test("expires entries and evicts the least recently used", async () => {
    const cache = memoryCache({ maxEntries: 2 });
    await cache.set("a", "1", 60_000);
    await cache.set("b", "2", 60_000);
    await cache.get("a");
    await cache.set("c", "3", 60_000);
    expect(await cache.get("b")).toBeUndefined();
    expect(await cache.get("a")).toBe("1");
    await cache.set("d", "4", 1);
    await Bun.sleep(5);
    expect(await cache.get("d")).toBeUndefined();
  });

  test("keeps maxBytes of entries at most, and none above a quarter of it", async () => {
    const cache = memoryCache({ maxBytes: 100 });
    const value = "x".repeat(19); // 20 with its key
    for (const key of ["a", "b", "c", "d", "e"]) await cache.set(key, value, 60_000);
    await cache.get("a");
    await cache.set("b", "y".repeat(19), 60_000); // replaced, not counted twice
    expect(await cache.get("c")).toBe(value);
    await cache.set("f", value, 60_000); // 120: the least recently used, d, goes
    expect(await cache.get("d")).toBeUndefined();
    expect(await cache.get("a")).toBe(value);
    await cache.set("g", "x".repeat(25), 60_000); // 26: not kept, and pushes nothing out
    expect(await cache.get("g")).toBeUndefined();
    for (const key of ["a", "b", "c", "e", "f"]) expect(await cache.get(key)).toBeDefined();
  });

  test("an expired entry frees its bytes", async () => {
    const cache = memoryCache({ maxBytes: 100 });
    await cache.set("a", "x".repeat(24), 1);
    await Bun.sleep(5);
    expect(await cache.get("a")).toBeUndefined();
    for (const key of ["b", "c", "d", "e"]) await cache.set(key, "x".repeat(24), 60_000);
    for (const key of ["b", "c", "d", "e"]) expect(await cache.get(key)).toBeDefined();
  });
});
