import { afterAll, beforeAll, describe, expect, type Mock, spyOn, test } from "bun:test";
import {
  AuthError,
  createIGDB,
  IGDBError,
  type IGDBProxyClientOptions,
  type IGDBServerClientOptions,
  LocalLimiter,
  NetworkError,
  PayloadTooLargeError,
  QueryError,
  QueueFullError,
  RateLimitError,
} from "../../src";
import { igdbProxy, type ProxyOptions } from "../../src/proxy";
import {
  apicalypseError,
  type Call,
  endpointTimedOut,
  fastPauses,
  isProbe,
  mockFetch,
  noAnswer,
  relationalFake,
  testClient,
} from "./helpers";

const ORIGIN = "https://app.example";

/** IGDB answers games by id, with an x-count header; a field named "bad" is an Apicalypse error. */
function igdbApi() {
  return mockFetch((call: Call) => {
    if (call.body.includes("bad")) return apicalypseError(400, "Syntax Error", "Invalid field bad");
    if (call.url.endsWith("/games/count")) return Response.json({ count: 42 });
    const ids = [...(call.body.match(/id = \(?([\d,]+)/)?.[1] ?? "1").matchAll(/\d+/g)].map(Number);
    return Response.json(
      ids.map((id) => ({ id, name: `Game ${id}` })),
      { headers: { "x-count": "42" } },
    );
  });
}

/** A browser client whose requests reach the proxy handler, and the server client behind it. */
function setup(
  options: Omit<ProxyOptions, "igdb"> = {},
  {
    api = igdbApi(),
    server = {},
    client = {},
  }: {
    api?: ReturnType<typeof mockFetch>;
    server?: Partial<IGDBServerClientOptions>;
    client?: Partial<IGDBProxyClientOptions>;
  } = {},
) {
  const handler = igdbProxy({ igdb: testClient(api.fetch, server), ...options });
  const browserCalls: Request[] = [];
  const browser = createIGDB({
    proxyUrl: "/api/igdb",
    limiter: new LocalLimiter({ requestsPerSecond: 1000, maxConcurrent: 1000, rateLimitPauseMs: 1 }),
    retryTimeoutMs: 200,
    fetch: (async (input: string | URL | Request, init?: RequestInit) => {
      const request = new Request(new URL(String(input), ORIGIN), init);
      browserCalls.push(request.clone());
      const response = await handler(request);
      init?.signal?.throwIfAborted();
      return response;
    }) as typeof fetch,
    ...client,
  });
  return { api, handler, browser, browserCalls };
}

const pathOf = (request: Request) => new URL(request.url).pathname.split("/").pop();

const post = (path: string, body: string, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}/api/igdb/${path}`, { method: "POST", body, headers });

/** A request whose body never ends, sent in 64-byte chunks, counting the chunks read. */
function endless(path: string, headers: Record<string, string> = {}) {
  const read = { chunks: 0 };
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        read.chunks++;
        controller.enqueue(new TextEncoder().encode(" ".repeat(64)));
      },
    },
    { highWaterMark: 0 },
  );
  const init = { method: "POST", body, headers, duplex: "half" };
  return { request: new Request(`${ORIGIN}/api/igdb/${path}`, init as RequestInit), read };
}

describe("browser client through igdbProxy", () => {
  test("raw() gives IGDB's x-count with withCount, on the server and through the proxy", async () => {
    const { api, browser } = setup();
    const server = testClient(api.fetch);
    const body = "fields name; where id = (2);";
    expect(await server.raw<unknown[]>("games", body)).toEqual([{ id: 2, name: "Game 2" }]);
    expect(await server.raw("games", body, { withCount: true })).toEqual({
      data: [{ id: 2, name: "Game 2" }],
      total: 42,
    });
    expect(await server.raw("games/count", "where id = (2);", { withCount: true })).toEqual({
      data: { count: 42 },
      total: null,
    });
    expect(await browser.raw("games", body, { withCount: true })).toEqual({
      data: [{ id: 2, name: "Game 2" }],
      total: 42,
    });
    expect(api.calls).toHaveLength(4);
  });

  test("queries reach IGDB with the server's credentials only", async () => {
    const { api, browser, browserCalls } = setup();
    const { data, total } = await browser.games
      .select("name")
      .where((g) => g.id.in(1, 2))
      .withCount();
    expect(data).toEqual([
      { id: 1, name: "Game 1" },
      { id: 2, name: "Game 2" },
    ]);
    expect(total).toBe(42);
    expect(browserCalls[0]?.url).toBe(`${ORIGIN}/api/igdb/games`);
    expect(browserCalls[0]?.headers.get("authorization")).toBeNull();
    expect(browserCalls[0]?.headers.get("client-id")).toBeNull();
    expect(api.calls[0]?.headers.authorization).toBe("Bearer token-1");
    expect(api.calls[0]?.headers["client-id"]).toBe("test-client");
    expect(await browser.games.count()).toBe(42);
  });

  test("batched queries go through as one multiquery", async () => {
    const { api, browser } = setup();
    const [a, b] = await Promise.all([
      browser.games.select("name").where((g) => g.id.eq(1)),
      browser.games.select("name").where((g) => g.id.eq(2)),
    ]);
    expect(a).toEqual([{ id: 1, name: "Game 1" }]);
    expect(b).toEqual([{ id: 2, name: "Game 2" }]);
    expect(api.calls.map((c) => c.url)).toEqual(["https://api.igdb.com/v4/multiquery"]);
  });

  test("IGDB's query errors reach the browser as QueryError with their details", async () => {
    const { browser } = setup();
    const error = (await browser.raw("games", "fields bad;").catch((e) => e)) as QueryError;
    expect(error).toBeInstanceOf(QueryError);
    expect(error.details[0]).toMatchObject({ title: "Syntax Error", cause: "Invalid field bad" });
  });

  test("endpoints outside the allowlist are refused, alone or in a multiquery", async () => {
    const { api, browser } = setup({ endpoints: ["games"] });
    const alone = await browser.platforms
      .select("name")
      .execute({ batch: false })
      .catch((e) => e);
    expect(alone).toBeInstanceOf(QueryError);
    expect(alone.message).toContain('Endpoint "platforms" is not available through this proxy');
    const batched = await browser
      .batch({ g: browser.games.select("name"), p: browser.platforms.select("name") })
      .catch((e) => e);
    expect(batched).toBeInstanceOf(QueryError);
    expect(api.calls).toHaveLength(0);
  });

  test("a limit above maxLimit is refused, text inside strings is not", async () => {
    const { api, browser } = setup({ maxLimit: 50 });
    expect(
      await browser.games
        .select("name")
        .limit(51)
        .execute({ batch: false })
        .catch((e) => e),
    ).toBeInstanceOf(QueryError);
    expect(api.calls).toHaveLength(0);
    await browser.raw("games", 'fields name; where name = "limit 900"; limit 50;');
    expect(api.calls).toHaveLength(1);
  });

  test("match() keeps to 50 rows, and a search takes the four endpoints of the games' names", async () => {
    const game = { id: 1, name: "The Witcher 3: Wild Hunt", game_type: 0 };
    const names = ["games", "alternative_names", "game_localizations"] as const;
    const through = (options: Omit<ProxyOptions, "igdb">) =>
      setup(options, { api: relationalFake({ games: [game] }) }).browser;
    // No game has the title: those that hold its words are asked for too.
    const matches = await through({ endpoints: names, maxLimit: 50 }).games.match({ name: "Wild Hunt" });
    expect(matches.map((match) => match.game.id)).toEqual([1]);
    const search = (term: string, options: Omit<ProxyOptions, "igdb">) =>
      through(options)
        .searchAll(term, { kinds: ["game"] })
        .execute();
    expect(await search("witcher", { endpoints: names })).toHaveLength(1);
    // Without IGDB's own search, two names of one game are not read together, and nothing fails.
    expect(await search("zelda botw", { endpoints: names })).toEqual([]);
    expect(await search("witcher", { maxLimit: 50 })).toHaveLength(1);
  });

  test("rows asked for by id together keep to maxLimit, once the proxy has said it", async () => {
    const { api, browser } = setup({ maxLimit: 50 });
    const ids = Array.from({ length: 60 }, (_, i) => i + 1);
    const cards = async () => {
      const games = await Promise.all(ids.map((id) => browser.games.select("name").findById(id)));
      expect(games.map((game) => game?.id)).toEqual(ids);
      return api.calls.splice(0).flatMap((call) => [...call.body.matchAll(/limit (\d+);/g)].map((m) => m[1]));
    };
    expect(await cards()).toEqual(["50", "10"]);
    expect(await cards()).toEqual(["50", "10"]);
  });

  test("a batch above maxBodyBytes is split, a query above it fails as PayloadTooLargeError", async () => {
    // Two blocks make a 97-byte multiquery, one block is 26 bytes.
    const { api, browser } = setup({ maxBodyBytes: 60 });
    const [a, b] = await Promise.all([
      browser.games.select("name").where((g) => g.id.eq(1)),
      browser.games.select("name").where((g) => g.id.eq(2)),
    ]);
    expect(a).toEqual([{ id: 1, name: "Game 1" }]);
    expect(b).toEqual([{ id: 2, name: "Game 2" }]);
    expect(api.calls.map((c) => c.url)).toEqual([
      "https://api.igdb.com/v4/games",
      "https://api.igdb.com/v4/games",
    ]);
    const error = (await browser
      .raw("games", `fields name; where name = "${"x".repeat(60)}";`)
      .catch((e) => e)) as PayloadTooLargeError;
    expect(error).toBeInstanceOf(PayloadTooLargeError);
    expect(error.message).toBe(
      "Request body too large on games: Refused by proxy: Request body larger than 60 bytes, this proxy's maximum",
    );
  });

  test("authorize() can refuse a request", async () => {
    const { api, browser, browserCalls } = setup({ authorize: (request) => request.headers.has("cookie") });
    expect(
      await browser.games
        .select("name")
        .execute()
        .catch((e) => e),
    ).toBeInstanceOf(QueryError);
    // Unlike a refused multiquery, its 403 fails a batch at once.
    const batched = await browser
      .batch({ a: browser.games.findById(1), b: browser.platforms.findById(2) })
      .catch((e) => e);
    expect(batched).toBeInstanceOf(QueryError);
    expect(browserCalls.map(pathOf)).toEqual(["games", "multiquery"]);
    expect(api.calls).toHaveLength(0);
  });

  test("a failure of the proxy's own credentials throws AuthError, without retries", async () => {
    // IGDB refuses the server's token.
    const revoked = setup(
      {},
      {
        api: mockFetch(() => Response.json({ message: "Authorization Failure" }, { status: 401 })),
        server: { clientSecret: undefined, accessToken: "revoked" },
      },
    );
    const error = (await revoked.browser.games
      .select("name")
      .execute()
      .catch((e) => e)) as AuthError;
    expect(error).toBeInstanceOf(AuthError);
    expect(error.message).toBe("Authentication failed on games: The proxy's Twitch credentials were refused");
    expect(revoked.browserCalls).toHaveLength(1);
    // Twitch refuses the server's secret.
    let tokenRequests = 0;
    const badSecret = setup(
      {},
      {
        server: {
          fetch: (async () => {
            tokenRequests++;
            return Response.json({ status: 403, message: "invalid client secret" }, { status: 403 });
          }) as unknown as typeof fetch,
        },
      },
    );
    await expect(badSecret.browser.games.select("name").execute()).rejects.toBeInstanceOf(AuthError);
    expect(badSecret.browserCalls).toHaveLength(1);
    expect(tokenRequests).toBe(1);
  });

  test("what the server's client has given up on is not asked for again", async () => {
    const down = () => Response.json({ message: "Service Unavailable" }, { status: 503 });
    const busy = () => Response.json({ message: "Too Many Requests" }, { status: 429 });
    const said = "IGDB server error 503 on games: ";
    for (const [igdb, type, timedOut, message] of [
      [down, NetworkError, false, `${said}The proxy could not reach IGDB`],
      [noAnswer, NetworkError, true, `${said}IGDB did not answer the proxy in time`],
      [endpointTimedOut, NetworkError, false, `${said}Endpoint request timed out`],
      [busy, RateLimitError, undefined, /rate limited/i],
    ] as const) {
      const { browser, browserCalls } = setup(
        {},
        {
          api: mockFetch(igdb),
          server: { retryTimeoutMs: 1, attemptTimeoutMs: 20 },
          client: { retryTimeoutMs: 5_000 },
        },
      );
      const error = await browser.games.select("name").catch((e) => e);
      expect(error).toBeInstanceOf(type);
      expect((error as NetworkError).timedOut).toBe(timedOut as boolean);
      expect((error as Error).message).toMatch(message);
      expect(browserCalls).toHaveLength(1);
    }
  });

  test("what the next try can pass is asked for again", async () => {
    // The server's queue is full once; then the app's own check of the visitor fails once.
    let refusals = 0;
    const once = (failure: Error) => {
      if (refusals++ === 0) throw failure;
      return true;
    };
    const limiter = {
      acquire: async () => {
        once(new QueueFullError("full"));
        return () => {};
      },
      reportRateLimited: () => {},
    };
    for (const [options, server] of [
      [{}, { limiter }],
      [{ authorize: () => once(new Error("the session store is down")) }, {}],
    ] as const) {
      refusals = 0;
      const { browser, browserCalls } = setup(options, { server, client: { retryTimeoutMs: 5_000 } });
      expect(await browser.games.select("name").findById(1)).toEqual({ id: 1, name: "Game 1" });
      expect(browserCalls).toHaveLength(2);
    }
  });

  test("a page of igdb-kit's own that is too long to build is read in halves", async () => {
    const range = Array.from({ length: 200 }, (_, i) => i + 1);
    const idsIn = (body: string) =>
      body
        .match(/id = \(([\d,]+)/)?.[1]
        ?.split(",")
        .map(Number) ?? [];
    for (const slow of [noAnswer, endpointTimedOut]) {
      const api = mockFetch((call) => {
        if (isProbe(call)) return Response.json([{ id: 1 }]);
        const ids = idsIn(call.body);
        return ids.length > 100 ? slow(call) : Response.json(ids.map((id) => ({ id })));
      });
      const { browser, browserCalls } = setup(
        {},
        { api, server: { retryTimeoutMs: 1, attemptTimeoutMs: 50 }, client: { retryTimeoutMs: 0 } },
      );
      expect((await browser.games.findByIds(range)).map((game) => game.id)).toEqual(range);
      const bodies = await Promise.all(browserCalls.map((request) => request.text()));
      expect(bodies.map((body) => (body === "limit 1;" ? "one row" : idsIn(body).length))).toEqual([
        200,
        "one row",
        100,
        100,
      ]);
    }
    // Below 100 rows, only IGDB's own words say that the page is too long to build.
    const api = mockFetch((call) => {
      const ids = idsIn(call.body);
      return ids.length > 30 ? endpointTimedOut() : Response.json(ids.map((id) => ({ id })));
    });
    const { browser, browserCalls } = setup({}, { api, server: { retryTimeoutMs: 1 } });
    expect(await browser.games.findByIds(range.slice(0, 60))).toHaveLength(60);
    expect(browserCalls).toHaveLength(4);
  });

  test("a request that gets no answer in time is not sent again: the server has tried meanwhile", async () => {
    const options = {
      api: mockFetch(noAnswer),
      client: { attemptTimeoutMs: 30, retryTimeoutMs: 5_000 },
    };
    const query = setup({}, options);
    const error = await query.browser.games.limit(1).catch((e) => e);
    expect(error).toBeInstanceOf(NetworkError);
    expect((error as Error).message).toBe("Request to games timed out after 30 ms");
    expect(query.browserCalls).toHaveLength(1);
    // A large page can be what takes so long: one row is asked for, to know.
    const page = setup({}, { ...options, client: { ...options.client, retryTimeoutMs: 0 } });
    const ids = Array.from({ length: 200 }, (_, i) => i + 1);
    await expect(page.browser.games.findByIds(ids).execute()).rejects.toBeInstanceOf(NetworkError);
    expect(await Promise.all(page.browserCalls.slice(1).map((request) => request.text()))).toEqual([
      "limit 1;",
    ]);
  });

  test("a page of HTML in place of IGDB is not asked for again", async () => {
    const html = () => new Response("<h1>Portal</h1>", { headers: { "content-type": "text/html" } });
    const { browser, browserCalls } = setup({}, { api: mockFetch(html), client: { retryTimeoutMs: 5_000 } });
    const error = await browser.games.select("name").catch((e) => e);
    expect(error).toBeInstanceOf(NetworkError);
    expect((error as Error).message).toEndWith("The proxy got a 200 that is not an answer of IGDB's");
    expect(browserCalls).toHaveLength(1);
  });

  test("a proxy that cannot be reached, or whose host fails, is asked again", async () => {
    let failures = 0;
    const answers = [
      () => Promise.reject(new TypeError("fetch failed")),
      () => new Response("<h1>Bad gateway</h1>", { status: 502 }),
      () => Response.json([{ id: 1 }]),
    ];
    const { browser } = setup(
      {},
      {
        client: {
          retryTimeoutMs: 5_000,
          fetch: (async () => await answers[failures++]?.()) as unknown as typeof fetch,
        },
      },
    );
    expect(await browser.games.limit(1)).toEqual([{ id: 1 }]);
    expect(failures).toBe(3);
  });

  test("behind multiquery: false, queries are sent one by one after the first refused multiquery", async () => {
    const { api, browser, browserCalls } = setup({ multiquery: false });
    expect(
      await browser.batch({
        a: browser.games.select("name").findById(1),
        b: browser.platforms.select("name").findById(2),
      }),
    ).toEqual({ a: { id: 1, name: "Game 1" }, b: { id: 2, name: "Game 2" } });
    expect(browserCalls.map(pathOf).sort()).toEqual(["games", "multiquery", "platforms"]);
    // From then on, no multiquery is sent.
    browserCalls.length = 0;
    expect(
      await Promise.all([browser.games.select("name").findById(3), browser.games.select("name").findById(4)]),
    ).toEqual([
      { id: 3, name: "Game 3" },
      { id: 4, name: "Game 4" },
    ]);
    expect(browserCalls.map(pathOf)).toEqual(["games", "games"]);
    expect(api.calls.some((call) => call.url.endsWith("/multiquery"))).toBe(false);
  });

  test("multiquery: false on the client sends batch(), views and tasks one query at a time", async () => {
    const api = relationalFake({
      games: [
        { id: 1, name: "Main", game_type: 0 },
        { id: 2, name: "Main GOTY", game_type: 0, version_parent: 1 },
      ],
      release_dates: [{ id: 101, game: 1, date: 300 }],
      entity_types: [{ id: 1, name: "Game" }],
      report_types: [{ id: 1, name: "Duplicate" }],
      reports: [{ id: 1, source_item_id: 10, target_item_id: 1, report_type: 1, entity_type: 1 }],
    });
    const { browser, browserCalls } = setup({ multiquery: false }, { api, client: { multiquery: false } });
    const view = browser.defineView("games", {
      select: ["name"],
      with: { dates: browser.release_dates.select("date") },
    });
    expect(await view.findById(1)).toMatchObject({ id: 1, name: "Main", dates: [{ id: 101, date: 300 }] });
    expect(
      await browser.batch({
        main: browser.games.select("name").findById(1),
        dates: browser.release_dates.count(),
      }),
    ).toEqual({ main: { id: 1, name: "Main" }, dates: 1 });
    expect((await browser.games.select("name").family(1))?.editions).toMatchObject([{ id: 2 }]);
    expect(await browser.games.removed([1, 10])).toEqual([{ id: 10, reason: "Duplicate", replacement: 1 }]);
    expect((await browser.games.match({ name: "Main" }))[0]?.game).toMatchObject({ id: 1 });
    expect(browserCalls.some((call) => pathOf(call) === "multiquery")).toBe(false);
  });

  test("cacheTtlMs keeps answers in the server client's cache", async () => {
    const { api, browser } = setup({ cacheTtlMs: 60_000 });
    await browser.raw("games", "fields name; where id = (1);");
    await browser.raw("games", "fields name; where id = (1);");
    expect(api.calls).toHaveLength(1);
  });

  test("cacheTtlMs does not keep one row, which says whether IGDB is up", async () => {
    for (const row of ["limit 1;", 'search "mario"; limit 1;']) {
      const { api, browser } = setup({ cacheTtlMs: 60_000 });
      await browser.raw("games", row);
      await browser.raw("games", row);
      expect(api.calls).toHaveLength(2);
    }
  });

  test("cacheTtlMs does not keep an answer that is not IGDB's", async () => {
    let down = true;
    const api = mockFetch(() => Response.json(down ? { message: "maintenance" } : [{ id: 1 }]));
    const { browser } = setup({ cacheTtlMs: 60_000 }, { api });
    await expect(browser.games.findById(1).execute()).rejects.toThrow(
      "a 200 that is not an answer of IGDB's",
    );
    down = false;
    expect(await browser.games.findById(1)).toEqual({ id: 1 });
  });
});

describe("a query that IGDB fails on each time, through igdbProxy", () => {
  fastPauses();
  let random: Mock<() => number>;
  beforeAll(() => {
    random = spyOn(Math, "random").mockReturnValue(0.6); // five pauses of 12 seconds in all
  });
  afterAll(() => {
    random.mockRestore();
  });

  test("a query that IGDB fails on is refused in the browser too, with the reason, and alone", async () => {
    const api = mockFetch((call) => {
      if (isProbe(call)) return Response.json([{ id: 1 }]);
      return call.body.includes('("167")')
        ? apicalypseError(500, "Internal Server Error", "Unexpected Server Error")
        : Response.json([{ id: 9 }]);
    });
    // The usual 30 seconds: a query is refused after ten.
    const { browser, browserCalls } = setup({}, { api, server: { retryTimeoutMs: undefined } });
    const wrong = browser.games.where('platforms = ("167")');
    const [error, ...others] = await Promise.all([
      wrong.catch((e) => e),
      browser.platforms.where("id = 9"),
      browser.genres.where("id = 9"),
    ]);
    expect(error).toBeInstanceOf(QueryError);
    expect((error as QueryError).status).toBe(400);
    expect((error as QueryError).message).toBe(
      "Invalid query on games: IGDB answers others and fails on this one each time (500 Unexpected Server " +
        "Error). Look for a text in a list of numbers, a list on a decimal field, or a tag above 2147483647",
    );
    expect(others).toEqual([[{ id: 9 }], [{ id: 9 }]]);
    // The three together, two and one, then one and one. One row is the server's to ask for.
    expect(browserCalls.map(pathOf).sort()).toEqual([
      "games",
      ...(browserCalls.length === 5 ? ["genres"] : []),
      "multiquery",
      ...(browserCalls.length === 5 ? ["multiquery", "platforms"] : ["multiquery"]),
    ]);
    // The server sends a batch to IGDB three times, since its halves come next, and the query alone six.
    const sent = (path: string) =>
      api.calls.filter((c) => c.url.endsWith(`/${path}`) && c.body.includes('("167")')).length;
    expect(sent("multiquery") % 3).toBe(0);
    expect(sent("multiquery")).toBeLessThanOrEqual(6);
    expect(sent("games")).toBe(6);
  });

  test("a multiquery written by hand in the browser is given six tries, as nobody cuts it", async () => {
    const api = mockFetch(
      () => Response.json([{ id: 1 }]),
      () => apicalypseError(500, "Internal Server Error", "Unexpected Server Error"),
    );
    const { browser, browserCalls } = setup({}, { api, server: { retryTimeoutMs: undefined } });
    const body = 'query games "a" { fields name; where platforms = ("167"); };';
    await expect(browser.raw("multiquery", body)).rejects.toThrow(
      "Invalid query on multiquery: IGDB answers",
    );
    expect(api.calls.filter((call) => !isProbe(call))).toHaveLength(6);
    expect(browserCalls).toHaveLength(1);
  });
});

describe("igdbProxy requests", () => {
  test("only POST to a known endpoint, never the webhooks API", async () => {
    const { handler } = setup();
    expect((await handler(new Request(`${ORIGIN}/api/igdb/games`))).status).toBe(405);
    expect((await handler(post("games/webhooks", "url=x"))).status).toBe(404);
    expect((await handler(post("nope", "fields *;"))).status).toBe(404);
  });

  test("rejects malformed multiqueries", async () => {
    const { api, handler } = setup({ maxBodyBytes: 100 });
    expect((await handler(post("multiquery", 'query games "a" { fields name;'))).status).toBe(400);
    expect((await handler(post("multiquery", 'fields name; query games "a" { fields name; };'))).status).toBe(
      400,
    );
    const ok = await handler(
      post("multiquery", 'query games "a" { fields name; where platforms = {6,48}; };'),
    );
    expect(ok.status).toBe(200);
    expect(api.calls).toHaveLength(1);
  });

  test("answers 413 to a body above maxBodyBytes, reading no further", async () => {
    const { api, handler } = setup({ maxBodyBytes: 100 });
    const over = await handler(post("games", `fields name; where name = "${"x".repeat(100)}";`));
    expect(over.status).toBe(413);
    expect(await over.json()).toEqual([
      {
        title: "Refused by proxy",
        status: 413,
        cause: "Request body larger than 100 bytes, this proxy's maximum",
      },
    ]);
    // Without content-length, reading stops past the limit; with a larger one declared, nothing is read.
    const streamed = endless("games");
    expect((await handler(streamed.request)).status).toBe(413);
    expect(streamed.read.chunks).toBe(2);
    const declared = endless("games", { "content-length": "1000" });
    expect((await handler(declared.request)).status).toBe(413);
    expect(declared.read.chunks).toBe(0);
    // Exactly 100 bytes pass.
    expect((await handler(post("games", `fields name; where name = "${"x".repeat(71)}";`))).status).toBe(200);
    expect(api.calls).toHaveLength(1);
  });

  test("authorize() runs before the body is read", async () => {
    const { handler } = setup({ authorize: () => false });
    const { request, read } = endless("games");
    expect((await handler(request)).status).toBe(403);
    expect(read.chunks).toBe(0);
  });

  test("multiquery can be turned off", async () => {
    const { handler } = setup({ multiquery: false });
    expect((await handler(post("multiquery", 'query games "a" { fields name; };'))).status).toBe(403);
  });

  test("CORS: preflight and headers for allowed origins only", async () => {
    const { handler } = setup({ allowOrigin: [ORIGIN] });
    const preflight = await handler(
      new Request(`${ORIGIN}/api/igdb/games`, { method: "OPTIONS", headers: { origin: ORIGIN } }),
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    const ok = await handler(post("games", "fields name;", { origin: ORIGIN }));
    expect(ok.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(ok.headers.get("access-control-expose-headers")).toBe("X-Count");
    const other = await handler(post("games", "fields name;", { origin: "https://evil.example" }));
    expect(other.headers.get("access-control-allow-origin")).toBeNull();
  });

  test("a failure of its own is a 503 that says what it is, never a 502, which Cloudflare replaces", async () => {
    const down = (status: number) => () => Response.json({ message: "down" }, { status });
    const refused = (status: number, title: string) => () => apicalypseError(status, title, "Why");
    const unreached = { message: "The proxy could not reach IGDB", error: "proxy_gave_up" };
    const limit = "Your request body exceeds the maximum allowed size of 32KB.";
    const tooLarge = { title: "Request Too Large", status: 413, cause: limit };
    const undecided =
      "IGDB is down, or the query holds a value it cannot read: a text in a list of numbers, a list on a " +
      "decimal field, or a tag above 2147483647";
    for (const [igdb, status, body] of [
      [down(503), 503, unreached],
      [down(504), 503, unreached],
      [endpointTimedOut, 503, { message: "Endpoint request timed out", error: "proxy_gave_up" }],
      [down(429), 429, { message: "Still rate limited after retrying games", error: "proxy_gave_up" }],
      // A server that gives up soon cannot tell whether the query or IGDB is at fault.
      [
        () => apicalypseError(500, "Internal Server Error", "Unexpected Server Error"),
        503,
        { message: undecided, error: "proxy_gave_up" },
      ],
      // What IGDB says of the query keeps its status.
      [refused(400, "Syntax Error"), 400, [{ title: "Syntax Error", status: 400, cause: "Why" }]],
      [refused(413, "Too Large"), 413, [{ title: "Too Large", status: 413, cause: "Why" }]],
      // From 40,000 bytes on, IGDB writes it as one object.
      [() => Response.json(tooLarge, { status: 413 }), 413, [tooLarge]],
      [refused(408, "Timeout"), 408, [{ title: "Timeout", status: 408, cause: "Why" }]],
    ] as const) {
      const client = testClient(mockFetch(igdb).fetch, { retryTimeoutMs: 1 });
      const handler = igdbProxy({ igdb: client, allowOrigin: "https://other.example" });
      const res = await handler(post("games", "fields name;", { origin: "https://other.example" }));
      expect(res.status).toBe(status);
      expect(await res.json()).toEqual(body);
      // Without it, a page of another address could not read why.
      expect(res.headers.get("access-control-allow-origin")).toBe("https://other.example");
    }
  });

  test("only what IGDB says reaches the browser, never the page of an inside address", async () => {
    const inside = "<h1>10.0.0.5</h1>";
    const answer = async (server: Partial<IGDBServerClientOptions>, options: Partial<ProxyOptions> = {}) => {
      const igdb = testClient(mockFetch(() => new Response("[]")).fetch, { retryTimeoutMs: 1, ...server });
      const res = await igdbProxy({ igdb, ...options })(post("games", "fields name;"));
      return [res.status, await res.json()];
    };
    const page = (status: number) => ({ fetch: mockFetch(() => new Response(inside, { status })).fetch });
    const json = (status: number, body: unknown) => ({
      fetch: mockFetch(() => Response.json(body, { status })).fetch,
    });
    const not = (status: number) => `The proxy got a ${status} that is not an answer of IGDB's`;
    expect(await answer(page(200))).toEqual([503, { message: not(200), error: "proxy_gave_up" }]);
    expect(await answer(page(404))).toEqual([404, { message: not(404) }]);
    const unreached = [503, { message: "The proxy could not reach IGDB", error: "proxy_gave_up" }];
    expect(await answer(page(502))).toEqual(unreached);
    // The error of another server can look like one of IGDB's, which writes its refusals as a list.
    const cause = "connect ECONNREFUSED 10.0.0.5:443";
    const problem = { title: "Bad Gateway", status: 502, cause, detail: cause, instance: "/v4/games" };
    const gaveUp = (message: string) => [503, { message, error: "proxy_gave_up" }];
    expect(await answer(json(200, { message: cause }))).toEqual(gaveUp(not(200)));
    expect(await answer(json(200, cause))).toEqual(gaveUp(not(200)));
    expect(await answer(json(302, problem))).toEqual(gaveUp(not(302)));
    expect(await answer(json(404, problem))).toEqual([404, [{ title: "Bad Gateway", status: 502 }]]);
    expect(await answer(json(502, problem))).toEqual(gaveUp("IGDB is down"));
    const broken = async () => {
      throw new TypeError("connect ECONNREFUSED 10.0.0.5:443");
    };
    expect(await answer({ fetch: broken })).toEqual(unreached);
    // Twitch's own slowness says nothing of IGDB.
    const twitch = async () => Response.json({ message: "Endpoint timed out at 10.0.0.5" }, { status: 504 });
    expect(await answer({ fetch: twitch })).toEqual(unreached);
    // What the next try can pass has no `error`.
    const full = new LocalLimiter({ maxQueueSize: 0 });
    expect(await answer({ limiter: full })).toEqual([503, { message: "Request queue is full (0 waiting)" }]);
    const authorize = () => {
      throw new Error("connect ECONNREFUSED 10.0.0.6:6379");
    };
    expect(await answer({}, { authorize })).toEqual([
      503,
      { message: "The proxy's own code failed, such as authorize()" },
    ]);
  });

  test("a failure of the proxy's own credentials is a 503, not a 401", async () => {
    const handler = igdbProxy({
      igdb: testClient(mockFetch(() => new Response("{}", { status: 401 })).fetch, {
        clientSecret: undefined,
        accessToken: "revoked",
      }),
    });
    const res = await handler(post("games", "fields name;"));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({
      message: "The proxy's Twitch credentials were refused",
      error: "proxy_credentials",
    });
  });

  test("needs a client made by createIGDB()", () => {
    expect(() => igdbProxy({ igdb: {} as never })).toThrow(IGDBError);
  });
});

describe("createIGDB in a browser", () => {
  test("refuses credentials but accepts proxyUrl", () => {
    const global = globalThis as { document?: unknown };
    global.document = {};
    try {
      expect(() => createIGDB({ clientId: "a", clientSecret: "b" })).toThrow(/proxyUrl/);
      expect(() => createIGDB({ proxyUrl: "/api/igdb" })).not.toThrow();
    } finally {
      delete global.document;
    }
  });
});
