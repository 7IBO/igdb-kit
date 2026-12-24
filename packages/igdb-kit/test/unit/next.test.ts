import { afterEach, describe, expect, test } from "bun:test";
import { AsyncLocalStorage } from "node:async_hooks";
import { createIGDB, type IGDBServerClientOptions, NetworkError } from "../../src";
import { mockFetch, testClient } from "./helpers";

/** What `next build` and `next start` reject a held `fetch` with. */
const hanging = () =>
  Object.assign(new Error("During prerendering, fetch() rejects when it is complete."), {
    digest: "HANGING_PROMISE_REJECTION",
  });
/** What `next dev` rejects it with when it drops the render it checks a page with. */
const dropped = () => new DOMException("This operation was aborted", "AbortError");
/** The same, for a page that reads the clock where it may not. */
const clock = () => new Error('Route "/year": Next.js encountered `new Date()` outside of <Suspense>.');

/**
 * A client on the `fetch` of Next.js 16 with Cache Components: called while a page is prepared, it
 * sends nothing, whatever its signal, and rejects once the page is ready.
 */
function nextApp(options: Partial<IGDBServerClientOptions> = {}, error: () => unknown = hanging) {
  const api = mockFetch(() => Response.json([{ id: 1, name: "Hades" }]));
  const left = error();
  const preparing = new AsyncLocalStorage<AbortSignal | undefined>();
  let asked = 0;
  const fetch = Object.assign(
    (input: string | URL | Request, init?: RequestInit) => {
      const ready = preparing.getStore();
      if (ready?.aborted) return Promise.reject(left);
      if (ready)
        return new Promise((_, reject) =>
          ready.addEventListener("abort", () => reject(left), { once: true }),
        );
      if (String(input).startsWith("data:")) asked++;
      return init?.signal?.aborted ? Promise.reject(init.signal.reason) : api.fetch(input, init);
    },
    { __nextPatched: true },
  ) as unknown as typeof globalThis.fetch;
  /** Runs `work` while a page is prepared; `ready()` ends the page. */
  const page = <T>(work: () => T) => {
    const controller = new AbortController();
    return { result: preparing.run(controller.signal, work), ready: () => controller.abort() };
  };
  return {
    igdb: testClient(fetch, options),
    fetch,
    page,
    /** Runs `work` as a function kept with `"use cache"`, wherever it is called. */
    kept: <T>(work: () => T) => preparing.run(undefined, work),
    api,
    paths: () => api.calls.map((call) => call.url.split("/v4/")[1]),
    asked: () => asked,
  };
}

const platformFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = platformFetch;
});

const tick = () => new Promise((resolve) => setTimeout(resolve, 20));

describe("Next.js preparing a page", () => {
  test("a query waits as fetch does, and ends with the page on Next.js's own error", async () => {
    const seen: unknown[] = [];
    const { igdb, page, api } = nextApp({
      hooks: { onRequest: (info) => seen.push(info), onRetry: (info) => seen.push(info) },
    });
    let state = "waits";
    const { result, ready } = page(() =>
      Promise.all(
        [
          igdb.games.select("name").execute(),
          igdb.games.search("hades").select("name").execute(),
          igdb.games.select("name").cache(60_000).execute(),
          igdb.games.select("name").count().execute(),
          igdb.raw("games", "fields name;"),
          igdb.webhooks.list(),
        ].map((query) => query.catch((error) => error.digest)),
      ),
    );
    result.then(() => {
      state = "ended";
    });
    await tick();
    expect(state).toBe("waits");
    ready();
    expect(new Set(await result)).toEqual(new Set(["HANGING_PROMISE_REJECTION"]));
    expect(api.calls).toEqual([]);
    expect(api.tokenFetches).toBe(0);
    expect(seen).toEqual([]);
  });

  test("a visitor's query never waits for it: the same query, its batch, its token", async () => {
    const { igdb, page, paths, api } = nextApp();
    const { result, ready } = page(() => igdb.games.select("name").execute());
    const visitor = await Promise.all([
      igdb.games.select("name").execute(),
      igdb.platforms.select("name").execute(),
    ]);
    expect(visitor.map((rows) => rows.length)).toEqual([1, 1]);
    expect(paths()).toEqual(["multiquery"]);
    expect(api.tokenFetches).toBe(1);
    ready();
    expect((await result.catch((error) => error)).digest).toBe("HANGING_PROMISE_REJECTION");
  });

  test('a function kept with "use cache" gets its answer before the page is ready', async () => {
    const { igdb, page, kept, paths } = nextApp();
    const { result } = page(() => {
      igdb.games
        .select("name")
        .execute()
        .catch(() => {});
      return kept(() => igdb.genres.select("name").execute());
    });
    expect((await result).length).toBe(1);
    expect(paths()).toEqual(["genres"]);
  });

  test("queries sent together stay in one request", async () => {
    const { igdb, paths, asked } = nextApp();
    await igdb.batch({ games: igdb.games.select("name"), genres: igdb.genres.select("name") });
    await Promise.all([igdb.games.select("name"), igdb.games.select("name"), igdb.themes.select("name")]);
    expect(paths()).toEqual(["multiquery", "multiquery"]);
    expect(asked()).toBe(5);
  });

  test("a render dropped by next dev ends its query, with no retry and nothing for a visitor to wait on", async () => {
    for (const error of [dropped, clock]) {
      const retries: unknown[] = [];
      const { igdb, page, api } = nextApp({ hooks: { onRetry: (info) => retries.push(info) } }, error);
      const { result, ready } = page(() =>
        igdb.games
          .select("name")
          .execute()
          .catch((error) => error.message),
      );
      await tick();
      ready();
      expect((await igdb.games.select("name")).length).toBe(1);
      expect(await result).toBe(error().message);
      expect(api.calls.length).toBe(1);
      expect(retries).toEqual([]);
    }
  });

  test("a client made before Next.js patches the global fetch waits too", async () => {
    const { fetch, page, api } = nextApp();
    globalThis.fetch = api.fetch;
    const igdb = createIGDB({ clientId: "made-first", accessToken: "token" });
    globalThis.fetch = fetch;
    const { result, ready } = page(() =>
      igdb.games
        .search("hades")
        .select("name")
        .execute()
        .catch((error) => error.digest),
    );
    await tick();
    ready();
    expect(await result).toBe("HANGING_PROMISE_REJECTION");
    expect(api.calls).toEqual([]);
  });

  test("a wrapper that aborts with an error of its own is answered in a visit, and waits in a page", async () => {
    for (const error of [hanging, dropped, clock]) {
      const { fetch, page, api } = nextApp({}, error);
      globalThis.fetch = fetch;
      const igdb = testClient(((url: string, init?: RequestInit) => {
        const own = new AbortController();
        if (init?.signal?.aborted) own.abort();
        return globalThis.fetch(url, { ...init, signal: own.signal });
      }) as typeof globalThis.fetch);
      expect((await igdb.games.select("name")).length).toBe(1);
      const { result, ready } = page(() =>
        igdb.themes
          .select("name")
          .execute()
          .catch((error) => error.message),
      );
      await tick();
      ready();
      expect(await result).toBe(error().message);
      expect(api.calls.length).toBe(1);
    }
  });

  test("a wrapper that fails with one same error is a network that fails", async () => {
    globalThis.fetch = nextApp().fetch;
    const offline = new Error("offline");
    const igdb = testClient((() => Promise.reject(offline)) as unknown as typeof globalThis.fetch, {
      retryTimeoutMs: 0,
    });
    await expect(igdb.games.select("name").execute()).rejects.toBeInstanceOf(NetworkError);
  });

  test("outside a page, or without Cache Components, nothing is asked", async () => {
    for (const page of [undefined, { cacheComponentsEnabled: false }]) {
      const { fetch, asked } = nextApp();
      globalThis.fetch = Object.assign(fetch, { __nextGetStaticStore: () => ({ getStore: () => page }) });
      expect((await testClient(fetch).games.select("name")).length).toBe(1);
      expect(asked()).toBe(0);
    }
    const { fetch, asked } = nextApp();
    globalThis.fetch = Object.assign(fetch, {
      __nextGetStaticStore: () => ({ getStore: () => ({ cacheComponentsEnabled: true }) }),
    });
    await testClient(fetch).games.select("name");
    expect(asked()).toBe(1);
  });

  test("the token is asked outside Next.js's fetch, whose build cache would keep it on disk", async () => {
    const { fetch, api } = nextApp();
    const through: string[] = [];
    globalThis.fetch = Object.assign(
      ((input: string, init?: RequestInit) => {
        through.push(input);
        return fetch(input, init);
      }) as typeof globalThis.fetch,
      { __nextPatched: true, _nextOriginalFetch: api.fetch },
    );
    const igdb = createIGDB({ clientId: "token-apart", clientSecret: "secret" });
    expect((await igdb.games.select("name")).length).toBe(1);
    expect(api.tokenFetches).toBe(1);
    expect(through.filter((url) => url.includes("twitch"))).toEqual([]);
    expect(through.filter((url) => url.includes("igdb.com")).length).toBe(1);
  });

  test("without Next.js, nothing is asked", async () => {
    const { fetch, calls } = mockFetch(() => Response.json([]));
    const urls: string[] = [];
    const igdb = testClient(((input: string | URL | Request, init?: RequestInit) => {
      urls.push(String(input));
      return fetch(input, init);
    }) as typeof globalThis.fetch);
    await igdb.games.select("name");
    expect(calls.length).toBe(1);
    expect(urls.filter((url) => url.startsWith("data:"))).toEqual([]);
  });
});
