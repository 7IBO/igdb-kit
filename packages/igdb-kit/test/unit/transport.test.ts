import { describe, expect, spyOn, test } from "bun:test";
import {
  AuthError,
  createIGDB,
  IGDBError,
  type IGDBProxyClientOptions,
  type Limiter,
  LocalLimiter,
  memoryTokenStore,
  NetworkError,
  PayloadTooLargeError,
  QueryError,
  QueryTimeoutError,
  RateLimitError,
  type RequestLog,
} from "../../src";
import { apicalypseError, mockFetch, noAnswer, testClient } from "./helpers";

describe("transport", () => {
  test("sends the IGDB headers and the Apicalypse body", async () => {
    const mock = mockFetch(() => Response.json([]));
    await testClient(mock.fetch).games.select("name").limit(1);
    expect(mock.calls[0]?.url).toBe("https://api.igdb.com/v4/games");
    expect(mock.calls[0]?.headers["client-id"]).toBe("test-client");
    expect(mock.calls[0]?.headers.authorization).toBe("Bearer token-1");
  });

  test("fetch is called on its own, as a browser and Cloudflare Workers require", async () => {
    const mock = mockFetch(() => Response.json([{ id: 1 }]));
    // Theirs answers this to a call as another object's method; Node.js's and Bun's take any.
    function strict(this: unknown, ...args: Parameters<typeof mock.fetch>) {
      if (this !== undefined && this !== globalThis) throw new TypeError("Illegal invocation");
      return mock.fetch(...args);
    }
    const client = testClient(strict as typeof mock.fetch, { retryTimeoutMs: 0 });
    expect(await client.games.limit(1)).toEqual([{ id: 1 }]);
    expect(mock.tokenFetches).toBe(1);
  });

  test("concurrent requests share one token fetch", async () => {
    const mock = mockFetch(() => Response.json([]));
    const client = testClient(mock.fetch);
    await Promise.all(Array.from({ length: 20 }, () => client.games.limit(1)));
    expect(mock.tokenFetches).toBe(1);
  });

  test("a 401 renews the token once and replays the request", async () => {
    const mock = mockFetch((call) =>
      call.headers.authorization === "Bearer token-1"
        ? Response.json({ message: "Authorization Failure" }, { status: 401 })
        : Response.json([{ id: 1 }]),
    );
    const client = testClient(mock.fetch);
    expect(await client.games.limit(1)).toEqual([{ id: 1 }]);
    expect(mock.tokenFetches).toBe(2);
    expect(mock.calls).toHaveLength(2);
  });

  test("a second 401 throws AuthError", async () => {
    const mock = mockFetch(() => Response.json({ message: "Authorization Failure" }, { status: 401 }));
    await expect(testClient(mock.fetch).games.limit(1).execute()).rejects.toBeInstanceOf(AuthError);
    expect(mock.calls).toHaveLength(2);
  });

  test("a 401 with a fixed accessToken is not retried", async () => {
    const mock = mockFetch(() => Response.json({ message: "nope" }, { status: 401 }));
    const client = testClient(mock.fetch, { clientSecret: undefined, accessToken: "fixed" });
    await expect(client.games.limit(1).execute()).rejects.toBeInstanceOf(AuthError);
    expect(mock.calls).toHaveLength(1);
    expect(mock.tokenFetches).toBe(0);
  });

  test("the token is reused from a shared store", async () => {
    const store = memoryTokenStore();
    await store.set({ token: "from-store", expiresAt: Date.now() + 30 * 86_400_000 });
    const mock = mockFetch(() => Response.json([]));
    await testClient(mock.fetch, { tokenStore: store }).games.limit(1);
    expect(mock.calls[0]?.headers.authorization).toBe("Bearer from-store");
    expect(mock.tokenFetches).toBe(0);
  });

  test("429 and 5xx are retried", async () => {
    const statuses = [429, 503, 200];
    const mock = mockFetch(() => {
      const status = statuses.shift() ?? 200;
      return status === 200
        ? Response.json([{ id: 1 }])
        : Response.json({ message: "Too Many Requests" }, { status });
    });
    expect(await testClient(mock.fetch).games.limit(1)).toEqual([{ id: 1 }]);
    expect(mock.calls).toHaveLength(3);
  });

  test("hooks.onRequest reports every try, multiquery blocks and cache hits, and its errors are ignored", async () => {
    const statuses = [503, 200];
    const mock = mockFetch(() => {
      const status = statuses.shift() ?? 200;
      return status === 200 ? Response.json([{ id: 1 }]) : Response.json({ message: "down" }, { status });
    });
    const logs: RequestLog[] = [];
    const client = testClient(mock.fetch, {
      hooks: {
        onRequest: (log) => {
          logs.push(log);
          throw new Error("a broken logger");
        },
      },
    });
    await client.games.select("name").limit(1).cache(60_000);
    await client.games.select("name").limit(1).cache(60_000);
    await client.batch({ a: client.games.limit(1), b: client.platforms.limit(1) });
    const fields = logs.map(({ durationMs, ...log }) => {
      expect(durationMs).toBeGreaterThanOrEqual(0);
      return log;
    });
    expect(fields).toEqual([
      { path: "games", method: "POST", status: 503, bytes: 18, attempt: 1, blocks: 1, cached: false },
      { path: "games", method: "POST", status: 200, bytes: 10, attempt: 2, blocks: 1, cached: false },
      { path: "games", method: "POST", status: 200, bytes: 10, attempt: 1, blocks: 1, cached: true },
      { path: "multiquery", method: "POST", status: 200, bytes: 69, attempt: 1, blocks: 2, cached: false },
    ]);
  });

  test("hooks.onRequest reports a request that got no answer with status 0", async () => {
    const logs: RequestLog[] = [];
    const broken = mockFetch(() => {
      throw new TypeError("fetch failed");
    });
    const client = testClient(broken.fetch, {
      retryTimeoutMs: 1,
      hooks: { onRequest: (log) => logs.push(log) },
    });
    await expect(client.games.limit(1).execute()).rejects.toBeInstanceOf(NetworkError);
    expect(logs.map((log) => [log.status, log.bytes, log.attempt])).toEqual([[0, 0, 1]]);
  });

  test("429 past the retry budget throws RateLimitError", async () => {
    const mock = mockFetch(() => Response.json({ message: "Too Many Requests" }, { status: 429 }));
    const client = testClient(mock.fetch, { retryTimeoutMs: 300 });
    await expect(client.games.limit(1).execute()).rejects.toBeInstanceOf(RateLimitError);
  });

  test("network errors are retried, then reported", async () => {
    let failures = 2;
    const mock = mockFetch(() => {
      if (failures-- > 0) throw new TypeError("fetch failed");
      return Response.json([]);
    });
    expect(await testClient(mock.fetch).games.limit(1)).toEqual([]);
    const broken = mockFetch(() => {
      throw new TypeError("fetch failed");
    });
    await expect(
      testClient(broken.fetch, { retryTimeoutMs: 200 }).games.limit(1).execute(),
    ).rejects.toBeInstanceOf(NetworkError);
  });

  test("an attempt that gets no answer in time throws a NetworkError marked timedOut", async () => {
    const hung = mockFetch(noAnswer);
    const error = await testClient(hung.fetch, { attemptTimeoutMs: 50, retryTimeoutMs: 1 })
      .games.limit(1)
      .execute()
      .catch((e) => e);
    expect(error).toBeInstanceOf(NetworkError);
    expect(error).toMatchObject({ timedOut: true, endpoint: "games", query: "limit 1;" });
    expect(error.message).toBe("Request to games timed out after 50 ms");
    const broken = mockFetch(() => {
      throw new TypeError("fetch failed");
    });
    const failed = await testClient(broken.fetch, { retryTimeoutMs: 1 })
      .games.limit(1)
      .execute()
      .catch((e) => e);
    expect(failed).toMatchObject({ timedOut: false, message: "Request to games failed: fetch failed" });
  });

  test("an attempt times out after 45 s by default", async () => {
    const timeout = spyOn(AbortSignal, "timeout");
    try {
      const mock = mockFetch(() => Response.json([]));
      await testClient(mock.fetch).games.limit(1);
      expect(timeout).toHaveBeenCalledWith(45_000);
      await testClient(mock.fetch, { attemptTimeoutMs: 1_000 }).games.limit(2);
      expect(timeout).toHaveBeenLastCalledWith(1_000);
    } finally {
      timeout.mockRestore();
    }
  });

  test("an attempt that gets no answer in time is retried, with a budget as short as the attempt timeout", async () => {
    const random = spyOn(Math, "random").mockReturnValue(0); // a first backoff of 100 ms
    try {
      let calls = 0;
      const mock = mockFetch((call) => (calls++ === 0 ? noAnswer(call) : Response.json([{ id: 1 }])));
      const client = testClient(mock.fetch, { attemptTimeoutMs: 200, retryTimeoutMs: 200 });
      expect(await client.games.limit(1)).toEqual([{ id: 1 }]);
      expect(mock.calls).toHaveLength(2);
    } finally {
      random.mockRestore();
    }
  });

  test("time waiting for a request slot does not use the retry budget", async () => {
    const random = spyOn(Math, "random").mockReturnValue(0); // backoffs of 100 ms
    try {
      // Each try waits 250 ms for its slot, more than the whole budget.
      const slow: Limiter = {
        acquire: async () => {
          await new Promise((resolve) => setTimeout(resolve, 250));
          return () => {};
        },
        reportRateLimited: () => {},
      };
      const statuses = [503, 503, 200];
      const mock = mockFetch(() => {
        const status = statuses.shift() ?? 200;
        return status === 200 ? Response.json([{ id: 1 }]) : Response.json({ message: "down" }, { status });
      });
      const client = testClient(mock.fetch, { limiter: slow, retryTimeoutMs: 300 });
      expect(await client.games.limit(1)).toEqual([{ id: 1 }]);
      expect(mock.calls).toHaveLength(3);
    } finally {
      random.mockRestore();
    }
  });

  test("a limiter that fails is asked again after a pause of the request's own", async () => {
    const mock = mockFetch(() => Response.json([{ id: 1 }]));
    const delays: number[] = [];
    let left = 2;
    const limiter: Limiter = {
      async acquire() {
        if (left-- > 0) throw new NetworkError("The queue cannot be reached");
        return () => {};
      },
      reportRateLimited() {},
    };
    const random = spyOn(Math, "random").mockReturnValue(0);
    try {
      const hooks = { onRetry: ({ delayMs }: { delayMs: number }) => delays.push(delayMs) };
      expect(await testClient(mock.fetch, { limiter, hooks }).games.limit(1)).toEqual([{ id: 1 }]);
    } finally {
      random.mockRestore();
    }
    expect(delays).toEqual([100, 100]);
  });

  test("errors name the endpoint, and a body that is not JSON is an IGDBError", async () => {
    const broken = mockFetch(() => {
      throw new TypeError("fetch failed");
    });
    const network = await testClient(broken.fetch, { retryTimeoutMs: 200 })
      .games.limit(1)
      .execute()
      .catch((e) => e);
    expect(network).toBeInstanceOf(NetworkError);
    expect(network).toMatchObject({ endpoint: "games", query: "limit 1;" });
    const limited = mockFetch(() => Response.json({ message: "Too Many Requests" }, { status: 429 }));
    const rate = await testClient(limited.fetch, { retryTimeoutMs: 300 })
      .games.limit(1)
      .execute()
      .catch((e) => e);
    expect(rate).toBeInstanceOf(RateLimitError);
    expect(rate).toMatchObject({ status: 429, endpoint: "games", query: "limit 1;" });
    // A proxyUrl that answers the app's HTML page.
    const html = mockFetch(
      () => new Response("<!doctype html><title>App</title>", { headers: { "content-type": "text/html" } }),
    );
    const page = await testClient(html.fetch)
      .games.limit(1)
      .execute()
      .catch((e) => e);
    expect(page).toBeInstanceOf(IGDBError);
    expect(page.message).toBe("Response of games is not JSON (text/html): <!doctype html><title>App</title>");
    expect(page).toMatchObject({ status: 200, endpoint: "games", query: "limit 1;" });
    expect(page.cause).toBeInstanceOf(SyntaxError);
  });

  test("a relative proxyUrl fails at once where no page completes it, and says so", async () => {
    const real = globalThis.fetch;
    const random = spyOn(Math, "random").mockReturnValue(0); // a first pause of 100 ms
    let asked = 0;
    const failing = (async () => {
      asked++;
      throw new TypeError("Failed to parse URL");
    }) as unknown as typeof globalThis.fetch;
    const failure = async (options: IGDBProxyClientOptions) => {
      asked = 0;
      const query = createIGDB({ retryTimeoutMs: 200, ...options }).games.limit(1);
      return await query.catch((e) => e);
    };
    try {
      globalThis.fetch = failing;
      for (const proxyUrl of ["/api/igdb", ""]) {
        const error = await failure({ proxyUrl });
        expect(error).toBeInstanceOf(IGDBError);
        expect(error).not.toBeInstanceOf(NetworkError);
        expect((error as Error).message).toBe(
          `proxyUrl is "${proxyUrl}", which only a page can complete. On a server, give the whole address, or use ` +
            "a client made with clientId and clientSecret",
        );
        expect(error).toMatchObject({ endpoint: "games", query: "limit 1;" });
        expect(asked).toBe(1);
      }
      // A whole address can fail for a while, and an app's own fetch can complete a relative one.
      expect(await failure({ proxyUrl: "https://app.example/api/igdb" })).toBeInstanceOf(NetworkError);
      expect(asked).toBeGreaterThan(1);
      expect(await failure({ proxyUrl: "/api/igdb/own", fetch: failing })).toBeInstanceOf(NetworkError);
      expect(asked).toBeGreaterThan(1);
      // In a page.
      const request = spyOn(globalThis, "Request").mockImplementation((() => ({})) as never);
      expect(await failure({ proxyUrl: "/api/igdb/page" })).toBeInstanceOf(NetworkError);
      request.mockRestore();
      expect(asked).toBeGreaterThan(1);
      // In a test that stands in for one, whose fetch completes the address when Request does not.
      const global = globalThis as { location?: unknown };
      global.location = { href: "http://localhost:3000/" };
      expect(await failure({ proxyUrl: "/api/igdb/test" })).toBeInstanceOf(NetworkError);
      delete global.location;
      expect(asked).toBeGreaterThan(1);
      // The same for the address of IGDB, as given to a client of a server.
      for (const baseUrl of ["igdb.example/v4", "igdb.example:443/v4", "https://"]) {
        const server = createIGDB({ clientId: "id", accessToken: "token", baseUrl });
        expect(((await server.games.limit(1).catch((e) => e)) as Error).message).toBe(
          `baseUrl is "${baseUrl}": a whole address starts with https:// or http://, then names its host`,
        );
      }
    } finally {
      globalThis.fetch = real;
      random.mockRestore();
    }
  });

  test("an address without its https:// or its host fails at once, in a page too", async () => {
    const real = globalThis.fetch;
    const global = globalThis as { location?: unknown };
    const random = spyOn(Math, "random").mockReturnValue(0); // a first pause of 100 ms
    let asked = 0;
    try {
      // `localhost:` reads as a scheme that nothing can fetch.
      globalThis.fetch = (async () => {
        asked++;
        throw new TypeError("fetch failed");
      }) as unknown as typeof globalThis.fetch;
      global.location = { href: "http://localhost:3000/" };
      const failure = async (proxyUrl: string) =>
        await createIGDB({ proxyUrl, retryTimeoutMs: 200 })
          .games.limit(1)
          .catch((e) => e);
      for (const proxyUrl of [
        "localhost:3000/api/igdb",
        "Localhost:3000",
        "localhost:3000/http://app.example",
        "https://", // an empty variable for the host
      ]) {
        asked = 0;
        const error = await failure(proxyUrl);
        expect(error).toBeInstanceOf(IGDBError);
        expect(error).not.toBeInstanceOf(NetworkError);
        expect((error as Error).message).toBe(
          `proxyUrl is "${proxyUrl}": a whole address starts with https:// or http://, then names its host`,
        );
        expect(asked).toBe(1);
      }
      for (const proxyUrl of [
        "http://localhost:3000/api/igdb",
        "HTTP:/localhost:3000/api/igdb", // fetch adds the slashes
        "https:localhost:3000/api/igdb",
        "capacitor://localhost/api/igdb",
        "/api:igdb",
      ])
        expect(await failure(proxyUrl)).toBeInstanceOf(NetworkError);
    } finally {
      delete global.location;
      globalThis.fetch = real;
      random.mockRestore();
    }
  });

  test("hooks.onRetry gives what failed: IGDB's answer, or the error of fetch", async () => {
    const random = spyOn(Math, "random").mockReturnValue(0);
    try {
      const reset = new TypeError("fetch failed");
      const answers = [
        () => apicalypseError(503, "Service Unavailable"),
        () => Promise.reject(reset),
        () => Response.json([{ id: 1 }]),
      ];
      const reasons: unknown[] = [];
      const hooks = { onRetry: ({ reason }: { reason: unknown }) => reasons.push(reason) };
      await testClient(mockFetch(() => (answers.shift() as () => Response)()).fetch, { hooks }).games.limit(
        1,
      );
      expect(reasons).toHaveLength(2);
      expect(reasons[0]).toBeInstanceOf(NetworkError);
      expect(reasons[0]).toMatchObject({ status: 503, endpoint: "games" });
      expect(reasons[1]).toBe(reset);
    } finally {
      random.mockRestore();
    }
  });

  test("400, 408 and 413 are not retried", async () => {
    // IGDB has already worked on it for 27 seconds.
    const slow = mockFetch(() => apicalypseError(408, "Request Timeout"));
    await expect(testClient(slow.fetch).games.limit(1).execute()).rejects.toBeInstanceOf(QueryTimeoutError);
    expect(slow.calls).toHaveLength(1);
    const bad = mockFetch(() => apicalypseError(400, "Syntax Error"));
    await expect(testClient(bad.fetch).games.limit(1).execute()).rejects.toBeInstanceOf(QueryError);
    expect(bad.calls).toHaveLength(1);
    const big = mockFetch(() => apicalypseError(413, "Payload Too Large", "Response exceeds 10MB limit."));
    await expect(testClient(big.fetch).games.limit(1).execute()).rejects.toBeInstanceOf(PayloadTooLargeError);
    expect(big.calls).toHaveLength(1);
  });

  test("an abort signal cancels an in-flight request and its retries", async () => {
    const mock = mockFetch(noAnswer);
    const controller = new AbortController();
    const pending = testClient(mock.fetch, { attemptTimeoutMs: 50 })
      .games.limit(1)
      .execute({ signal: controller.signal });
    await Bun.sleep(20);
    expect(mock.calls).toHaveLength(1);
    controller.abort(new Error("stop"));
    await expect(pending).rejects.toThrow("stop");
    expect(mock.calls[0]?.signal?.aborted).toBe(true);
    await Bun.sleep(100);
    expect(mock.calls).toHaveLength(1);
  });

  test("a request waits for its token without holding a request slot", async () => {
    let answerToken = () => {};
    const tokenAsked = new Promise<void>((resolve) => {
      answerToken = resolve;
    });
    const mock = mockFetch(() => Response.json([{ id: 1 }]));
    const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      if (String(input).startsWith("https://id.twitch.tv")) await tokenAsked;
      return mock.fetch(input, init);
    }) as typeof globalThis.fetch;
    const limiter = new LocalLimiter({ requestsPerSecond: 1000, maxConcurrent: 8 });
    const igdb = testClient(fetch, { limiter });
    const queries = [1, 2, 3].map((id) => igdb.games.where(`id = ${id}`).execute({ batch: false }));
    await Bun.sleep(20);
    expect([limiter.inFlight, limiter.queued]).toEqual([0, 0]);
    answerToken();
    expect(await Promise.all(queries)).toEqual([[{ id: 1 }], [{ id: 1 }], [{ id: 1 }]]);
    expect(mock.tokenFetches).toBe(1);
  });

  test("bad Twitch credentials fail fast", async () => {
    const fetch = (async () =>
      Response.json(
        { status: 403, message: "invalid client secret" },
        { status: 403 },
      )) as unknown as typeof globalThis.fetch;
    await expect(testClient(fetch).games.limit(1).execute()).rejects.toBeInstanceOf(AuthError);
  });
});
