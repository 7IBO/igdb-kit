import { describe, expect, test } from "bun:test";
import { AsyncLocalStorage } from "node:async_hooks";
import type { IGDBServerClientOptions } from "../../src";
import { mockFetch, testClient } from "./helpers";

/**
 * A client on the `fetch` of Next.js 16 with Cache Components: called while a page is prepared, it
 * sends nothing, whatever its signal, and rejects once the page is ready.
 */
function nextApp(options: Partial<IGDBServerClientOptions> = {}) {
  const api = mockFetch(() => Response.json([{ id: 1, name: "Hades" }]));
  const preparing = new AsyncLocalStorage<AbortSignal | undefined>();
  let asked = 0;
  const fetch = Object.assign(
    (input: string | URL | Request, init?: RequestInit) => {
      const ready = preparing.getStore();
      if (ready) {
        const left = Object.assign(new Error("During prerendering, fetch() rejects when it is complete."), {
          digest: "HANGING_PROMISE_REJECTION",
        });
        if (ready.aborted) return Promise.reject(left);
        return new Promise((_, reject) =>
          ready.addEventListener("abort", () => reject(left), { once: true }),
        );
      }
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
    page,
    /** Runs `work` as a function kept with `"use cache"`, wherever it is called. */
    kept: <T>(work: () => T) => preparing.run(undefined, work),
    api,
    paths: () => api.calls.map((call) => call.url.split("/v4/")[1]),
    asked: () => asked,
  };
}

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
