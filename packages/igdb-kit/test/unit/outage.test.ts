import { afterAll, beforeAll, describe, expect, type Mock, spyOn, test } from "bun:test";
import {
  AuthError,
  ExternalGameSource,
  type IGDBClient,
  IGDBError,
  type Limiter,
  NetworkError,
  QueryError,
  RateLimitError,
  type RequestLog,
} from "../../src";
import {
  apicalypseError,
  type Call,
  endpointTimedOut,
  fastPauses,
  isProbe,
  mockFetch,
  noAnswer,
  testClient,
} from "./helpers";

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const idsIn = (call: Call) =>
  call.body
    .match(/id = \(?([\d,]+)/)?.[1]
    ?.split(",")
    .map(Number) ?? [];
const paths = (calls: Call[]) => calls.map((call) => call.url.split("/v4/")[1]);

/** Games by id, `refuse` answering the lists above 100 ids. */
const games = (refuse: (call: Call) => Response | Promise<Response>, probe?: () => Response) =>
  mockFetch((call) => {
    if (isProbe(call)) return probe?.() ?? Response.json([{ id: 1 }]);
    const ids = idsIn(call);
    return ids.length > 100 ? refuse(call) : Response.json(ids.map((id) => ({ id, name: `game ${id}` })));
  });

let random: Mock<() => number>;
beforeAll(() => {
  random = spyOn(Math, "random").mockReturnValue(0); // pauses of 100 ms
});
afterAll(() => {
  random.mockRestore();
});

describe("when IGDB is down", () => {
  const options = { attemptTimeoutMs: 20, retryTimeoutMs: 1 };
  const october = { from: "2026-10-01", to: "2026-11-01" };
  const drain = async (pages: AsyncIterable<unknown>) => {
    for await (const _ of pages);
  };
  /** Calls that read pages of their own, long enough to be halved several times. */
  const calls: Record<string, (igdb: IGDBClient) => PromiseLike<unknown>> = {
    "findByIds()": (igdb) => igdb.games.select("name").findByIds(range(1, 2000)),
    "iterate()": (igdb) => drain(igdb.games.select("name").iterate()),
    "sync()": (igdb) => drain(igdb.games.select("name").sync()),
    "findByGames()": (igdb) => igdb.release_dates.findByGames(range(1, 500)),
    "findByExternalIds()": (igdb) =>
      igdb.games.select("name").findByExternalIds(ExternalGameSource.Steam, range(1, 100).map(String)),
    "releases()": (igdb) => igdb.games.select("name").releases(october),
  };
  for (const [name, call] of Object.entries(calls)) {
    test(`${name} asks for one row after its first request, then fails like any query`, async () => {
      for (const down of [noAnswer, endpointTimedOut]) {
        const mock = mockFetch(down);
        const error = await call(testClient(mock.fetch, options)).then(undefined, (e) => e);
        expect(error).toBeInstanceOf(NetworkError);
        expect(mock.calls.map(isProbe)).toEqual([false, true]);
        // The error is the page's own.
        expect(error.query).toBe(mock.calls[0]?.body);
        expect(error.endpoint).toBe(paths(mock.calls)[0]);
      }
    });
  }

  test("tries again until the retry budget runs out", async () => {
    const requests: RequestLog[] = [];
    const mock = mockFetch(endpointTimedOut);
    const igdb = testClient(mock.fetch, {
      retryTimeoutMs: 1_500,
      hooks: { onRequest: (request) => requests.push(request) },
    });
    const names = igdb.games.select("name").findByIds(range(1, 300));
    await expect(names.execute()).rejects.toBeInstanceOf(NetworkError);
    expect(mock.calls.length).toBeGreaterThan(2);
    expect(mock.calls.map(isProbe)).toEqual(mock.calls.map((_, i) => i > 0));
    expect(requests.map((request) => request.attempt)).toEqual(range(1, mock.calls.length));
  });

  test("the retry budget starts when the page fails, not one row", async () => {
    const mock = mockFetch(noAnswer);
    const igdb = testClient(mock.fetch, { attemptTimeoutMs: 20, retryTimeoutMs: 150 });
    await expect(igdb.games.findByIds(range(1, 500)).execute()).rejects.toBeInstanceOf(NetworkError);
    // One row 100 ms after the page, then 30 ms are left: too few for another try.
    expect(mock.calls.map(isProbe)).toEqual([false, true]);
  });
});

describe("when IGDB is up but too slow for a page", () => {
  test("rows heavier than those read before are read in halves all the same", async () => {
    for (const slow of [noAnswer, endpointTimedOut]) {
      const mock = games(slow);
      const names = testClient(mock.fetch, { attemptTimeoutMs: 50 }).games.select("name");
      // A row of 30 bytes: 300 of them look light.
      expect(await names.findById(1)).toEqual({ id: 1, name: "game 1" });
      expect((await names.findByIds(range(1, 300))).map((game) => game.id)).toEqual(range(1, 300));
    }
  });

  test("one row is asked for whatever is left of the retry budget", async () => {
    const mock = games(endpointTimedOut);
    const igdb = testClient(mock.fetch, { retryTimeoutMs: 0 });
    expect(await igdb.games.findByIds(range(1, 200))).toHaveLength(200);
    expect(mock.calls.map((call) => (isProbe(call) ? "one row" : idsIn(call).length))).toEqual([
      200,
      "one row",
      100,
      100,
    ]);
  });

  test("a page that times out after another failure is read in halves too", async () => {
    let failures = 0;
    const mock = games(() =>
      failures++ === 0 ? apicalypseError(503, "Service Unavailable") : endpointTimedOut(),
    );
    expect(await testClient(mock.fetch).games.findByIds(range(1, 200))).toHaveLength(200);
    expect(mock.calls.map((call) => (isProbe(call) ? "one row" : idsIn(call).length))).toEqual([
      200,
      200,
      "one row",
      100,
      100,
    ]);
  });

  test("one row is asked for soon, however long the pauses had become", async () => {
    random.mockReturnValue(0.1); // a tenth of 600, 1,200 and 2,400 ms, plus 100
    const retries: { attempt: number; delayMs: number }[] = [];
    let failures = 0;
    const mock = games(() => (failures++ < 2 ? apicalypseError(503, "Unavailable") : endpointTimedOut()));
    const igdb = testClient(mock.fetch, {
      hooks: { onRetry: ({ attempt, delayMs }) => retries.push({ attempt, delayMs }) },
    });
    await igdb.games.findByIds(range(1, 200));
    expect(retries).toEqual([
      { attempt: 1, delayMs: 160 },
      { attempt: 2, delayMs: 220 },
      { attempt: 3, delayMs: 160 },
    ]);
    random.mockReturnValue(0);
  });

  test("one row is waited for 5 seconds at most once the retry budget is spent", async () => {
    const timeout = spyOn(AbortSignal, "timeout");
    const clock = spyOn(Date, "now").mockReturnValue(Date.now());
    for (const [retryTimeoutMs, attemptTimeoutMs, wait] of [
      [30_000, 45_000, 45_000],
      [0, 45_000, 5_000],
      [0, 2_000, 2_000],
    ] as const) {
      const mock = games(endpointTimedOut);
      const igdb = testClient(mock.fetch, { retryTimeoutMs, attemptTimeoutMs });
      await igdb.games.findById(1); // gets the token
      timeout.mockClear();
      await igdb.games.findByIds(range(1, 200));
      expect(timeout.mock.calls.map(([ms]) => ms)).toEqual([
        attemptTimeoutMs,
        wait,
        attemptTimeoutMs,
        attemptTimeoutMs,
      ]);
    }
    timeout.mockRestore();
    clock.mockRestore();
  });

  test("a page that times out long past the budget leaves one row its 5 seconds", async () => {
    let now = Date.now();
    const clock = spyOn(Date, "now").mockImplementation(() => now);
    const soon = AbortSignal.timeout.bind(AbortSignal);
    const timeout = spyOn(AbortSignal, "timeout").mockImplementation(() => soon(1));
    let tries = 0;
    const mock = games((call) => {
      if (tries++ === 0) return new Response("", { status: 503 });
      now += 45_000;
      return noAnswer(call);
    });
    try {
      const igdb = testClient(mock.fetch, { retryTimeoutMs: 30_000 });
      expect(await igdb.games.findByIds(range(1, 200))).toHaveLength(200);
      // The token, the page twice, one row, then the page in halves.
      const waits = timeout.mock.calls.map(([ms]) => ms);
      expect(waits).toEqual([10_000, 45_000, 45_000, 5_000, 45_000, 45_000]);
    } finally {
      timeout.mockRestore();
      clock.mockRestore();
    }
  });

  test("the request for one row is reported as such", async () => {
    const requests: RequestLog[] = [];
    const mock = games(endpointTimedOut);
    const igdb = testClient(mock.fetch, { hooks: { onRequest: (request) => requests.push(request) } });
    await igdb.games.findByIds(range(1, 1000));
    // Two pages of 500 ids in a multiquery, then one row of their endpoint.
    expect(requests.slice(0, 2)).toEqual([
      expect.objectContaining({ path: "multiquery", blocks: 2, status: 504, attempt: 1 }),
      expect.objectContaining({ path: "games", blocks: 1, status: 200, attempt: 2 }),
    ]);
  });

  test("what one row is answered is reported under its own path", async () => {
    const refusals: string[] = [];
    const hooks = {
      onRateLimited: ({ path }: { path: string }) => refusals.push(`429 ${path}`),
      onAuthError: ({ path }: { path: string }) => refusals.push(`401 ${path}`),
    };
    const answers = [
      () => apicalypseError(429, "Too Many Requests"),
      () => Response.json({ message: "Authorization Failure" }, { status: 401 }),
      () => Response.json({ message: "Authorization Failure" }, { status: 401 }),
    ];
    const mock = games(endpointTimedOut, () => (answers.shift() as () => Response)());
    const pages = testClient(mock.fetch, { hooks }).games.findByIds(range(1, 1000));
    await expect(pages.execute()).rejects.toBeInstanceOf(AuthError);
    expect(paths(mock.calls)[0]).toBe("multiquery");
    expect(refusals).toEqual(["429 games", "401 games"]);
  });

  test("a page of HTML in place of one row fails the call at once, with what it says", async () => {
    const html = () => new Response("<h1>Maintenance</h1>", { headers: { "content-type": "text/html" } });
    const mock = games(endpointTimedOut, html);
    const pages = testClient(mock.fetch).games.findByIds(range(1, 200)).execute();
    await expect(pages).rejects.toThrow("Response of games is not JSON (text/html): <h1>Maintenance</h1>");
    await expect(pages).rejects.toBeInstanceOf(IGDBError);
    expect(mock.calls.map(isProbe)).toEqual([false, true]);
  });

  test("a proxy that refuses to give one row is up", async () => {
    const mock = games(endpointTimedOut, () => apicalypseError(403, "Refused by proxy", "Not authorized"));
    expect(await testClient(mock.fetch).games.findByIds(range(1, 200))).toHaveLength(200);
  });

  test("credentials refused meanwhile are an AuthError", async () => {
    const refused = () => Response.json({ message: "Authorization Failure" }, { status: 401 });
    const mock = games(endpointTimedOut, refused);
    const error = await testClient(mock.fetch)
      .games.findByIds(range(1, 200))
      .catch((e) => e);
    expect(error).toBeInstanceOf(AuthError);
    // Once with the token, once with a new one.
    expect(mock.calls.map(isProbe)).toEqual([false, true, true]);
  });
});

const MINUTE = 60_000;
const failed = () => apicalypseError(500, "Internal Server Error", "Unexpected Server Error");
const oneRow = () => Response.json([{ id: 1 }]);
const found = () => Response.json([{ id: 7, name: "Found" }]);
/** The platforms given as texts, which igdb-kit does not see in a filter written as a text. */
const wrong = (igdb: IGDBClient) => igdb.games.select("name").where('platforms = ("167")').limit(3);
const said = (error: unknown) => (error as Error).message;
const REASON =
  "IGDB answers others and fails on this one each time (500 Unexpected Server Error). " +
  "Look for a text in a list of numbers, a list on a decimal field, or a tag above 2147483647";
const FAILED = "IGDB server error 500 on games: Internal Server Error: Unexpected Server Error";
/** What left, in order: the query, or one row of its table. */
const sent = (calls: Call[]) => calls.map((call) => (isProbe(call) ? "row" : "query")).join(" ");
/** IGDB giving these answers in turn, then the last one for ever. */
const inTurn = (...answers: (() => Response | Promise<Response>)[]) =>
  mockFetch(() =>
    (answers.length > 1 ? (answers.shift() as () => Response) : (answers[0] as () => Response))(),
  );
/** IGDB giving `all` to everything until `from`, then a 500 to all but one row until `to`. */
const partlyDown = (from: number, to: number, all = () => new Response("", { status: 502 })) => {
  const start = Date.now();
  return mockFetch((call) => {
    const since = Date.now() - start;
    if (since < from) return all();
    if (isProbe(call)) return oneRow();
    if (since < to) return failed();
    if (call.url.endsWith("/count")) return Response.json({ count: 1 });
    return idsIn(call).length > 1 ? Response.json(idsIn(call).map((id) => ({ id }))) : found();
  });
};

describe("when IGDB fails on a query with a 500 of its own", () => {
  fastPauses();
  /** A third of it is five pauses of 100 ms, what comes before the sixth failure here. */
  const retryTimeoutMs = 1_500;

  test("the query is refused at its sixth failure in a row, IGDB answering one row in between", async () => {
    const mock = mockFetch((call) => (isProbe(call) ? oneRow() : failed()));
    const error = await wrong(testClient(mock.fetch, { retryTimeoutMs })).catch((e) => e);
    expect(error).toBeInstanceOf(QueryError);
    expect(said(error)).toBe(`Invalid query on games: ${REASON}`);
    expect(error).toMatchObject({
      status: 500,
      endpoint: "games",
      query: 'fields name; where platforms = ("167"); limit 3;',
      details: [{ title: "Internal Server Error", status: 500, cause: "Unexpected Server Error" }],
    });
    expect(sent(mock.calls)).toBe("query query row query row query row query row query");
    expect(new Set(paths(mock.calls))).toEqual(new Set(["games"]));
  });

  test("the pauses grow, so that a part of IGDB has ten seconds or so to come back", async () => {
    random.mockReturnValue(0.52);
    try {
      const pauses: number[] = [];
      const hooks = { onRetry: ({ delayMs }: { delayMs: number }) => pauses.push(delayMs) };
      const client = (mock: { fetch: typeof fetch }) =>
        testClient(mock.fetch, { hooks, retryTimeoutMs: undefined });
      const never = mockFetch((call) => (isProbe(call) ? oneRow() : failed()));
      await expect(wrong(client(never)).execute()).rejects.toBeInstanceOf(QueryError);
      expect(pauses.map(Math.round)).toEqual([412, 724, 1_348, 2_596, 5_092]);
      // A part of IGDB is down for a while, and still gives one row.
      const back = inTurn(failed, failed, oneRow, failed, oneRow, failed, oneRow, failed, oneRow, found);
      expect(await wrong(client(back))).toEqual([{ id: 7, name: "Found" }]);
    } finally {
      random.mockReturnValue(0);
    }
  });

  test("a longer retry budget gives it longer, and answers before a browser leaves its proxy", async () => {
    random.mockReturnValue(0.5);
    try {
      for (const retryTimeoutMs of [2 * MINUTE, 5 * MINUTE, Number.POSITIVE_INFINITY]) {
        const patient = (mock: { fetch: typeof fetch }) => testClient(mock.fetch, { retryTimeoutMs });
        expect(await wrong(patient(partlyDown(0, 25_000)))).toEqual([{ id: 7, name: "Found" }]);
        const asked = Date.now();
        const never = wrong(patient(partlyDown(0, Number.POSITIVE_INFINITY)));
        await expect(never.execute()).rejects.toBeInstanceOf(QueryError);
        expect(Date.now() - asked).toBeWithin(30_000, 45_000);
      }
    } finally {
      random.mockReturnValue(0);
    }
  });

  test("what comes before the first of these failures is no time given to the query", async () => {
    // Six failures take 13 seconds.
    random.mockReturnValue(0.25);
    try {
      const wait = () => apicalypseError(429, "Too Many Requests");
      for (const all of [undefined, wait]) {
        const mock = partlyDown(100_000, 125_000, all);
        const patient = testClient(mock.fetch, { retryTimeoutMs: 5 * MINUTE });
        expect(await wrong(patient)).toEqual([{ id: 7, name: "Found" }]);
        expect(mock.calls.filter(isProbe).length).toBeGreaterThan(5);
      }
    } finally {
      random.mockReturnValue(0);
    }
  });

  test("a query of the methods is never the one at fault: they refuse what IGDB cannot read", async () => {
    random.mockReturnValue(0.5);
    try {
      const readings: Record<string, (igdb: IGDBClient) => Promise<unknown>> = {
        "a list": async (igdb) => igdb.games.where((g) => g.rating.gte(80)).limit(3),
        "a search": async (igdb) => igdb.games.search("zelda").limit(3),
        "a count": async (igdb) => igdb.games.where((g) => g.rating.gte(80)).count(),
        "one by its id": async (igdb) => igdb.games.findById(7),
        "many by their ids": async (igdb) => igdb.games.findByIds(range(1, 400)),
        "igdb-kit's own filters": async (igdb) =>
          igdb.games.findByExternalIds(ExternalGameSource.Steam, ["1"]),
        "a long reading": async (igdb) => {
          for await (const row of igdb.games.where((g) => g.rating.gte(80)).iterate()) return row;
        },
      };
      for (const [name, read] of Object.entries(readings)) {
        // A part of IGDB is down for all the budget but five seconds.
        const back = partlyDown(0, 4 * MINUTE + 55_000);
        const row = await read(testClient(back.fetch, { retryTimeoutMs: 5 * MINUTE })).then(() => "answered");
        expect([name, row, back.calls.filter(isProbe).length]).toEqual([name, "answered", 0]);
      }
    } finally {
      random.mockReturnValue(0);
    }
  });

  test("the time a try waits for its request slot is not given to the query, nor taken from it", async () => {
    const limiter: Limiter = {
      acquire: async () => {
        await new Promise((resolve) => setTimeout(resolve, 20_000));
        return () => {};
      },
      reportRateLimited: () => {},
    };
    const mock = mockFetch((call) => (isProbe(call) ? oneRow() : failed()));
    const error = await wrong(testClient(mock.fetch, { limiter, retryTimeoutMs })).catch((e) => e);
    expect(error).toBeInstanceOf(QueryError);
    expect(sent(mock.calls)).toBe("query query row query row query row query row query");
  });

  test("one row that fails too is an outage: the query is sent again until IGDB is back", async () => {
    const rowFails: Record<string, () => Response | Promise<Response>> = {
      "a 500 of its own": failed,
      "too long to answer": () => apicalypseError(408, "Request Timeout"),
      "a status of a gateway": () => new Response("", { status: 522 }),
      "an answer that is no list": () => Response.json({ message: "Service Unavailable" }),
      "no connection": () => Promise.reject(new TypeError("fetch failed")),
    };
    for (const fails of Object.values(rowFails)) {
      const mock = inTurn(failed, failed, fails, ...Array.from({ length: 8 }, () => failed), found);
      expect(await wrong(testClient(mock.fetch))).toEqual([{ id: 7, name: "Found" }]);
      expect(sent(mock.calls)).toBe(`query query row${" query".repeat(9)}`);
    }
  });

  test("one row that has to wait its turn, or for a token, is no outage", async () => {
    const wait = () => apicalypseError(429, "Too Many Requests");
    const refused = () => Response.json({ message: "Authorization Failure" }, { status: 401 });
    for (const [later, ...twitch] of [[wait], [refused], [refused, 200, 503]] as const) {
      const mock = inTurn(
        failed,
        failed,
        later,
        oneRow,
        failed,
        oneRow,
        failed,
        oneRow,
        failed,
        oneRow,
        failed,
      );
      // Twitch's own failure, as it is asked for another token, is not IGDB's either.
      const statuses: number[] = [...twitch];
      const fetch = (async (url, init) =>
        String(url).startsWith("https://id.twitch.tv") && statuses.shift() === 503
          ? new Response("", { status: 503 })
          : mock.fetch(url, init)) as typeof mock.fetch;
      await expect(wrong(testClient(fetch, { retryTimeoutMs })).execute()).rejects.toBeInstanceOf(QueryError);
      expect(statuses).toEqual([]);
      expect(sent(mock.calls)).toBe("query query row row query row query row query row query");
    }
  });

  test("a query fails like any other while IGDB fails on all of them", async () => {
    const mock = mockFetch(failed);
    const error = await wrong(testClient(mock.fetch, { retryTimeoutMs: 550 })).catch((e) => e);
    expect(error).toBeInstanceOf(NetworkError);
    expect(error).toMatchObject({ status: 500, timedOut: false, endpoint: "games" });
    expect(said(error)).toBe(FAILED);
    expect(sent(mock.calls)).toStartWith("query query row query query");
  });

  test("without the time to tell, the error names both causes", async () => {
    const mock = mockFetch((call) => (isProbe(call) ? oneRow() : failed()));
    for (const retryTimeoutMs of [0, 115]) {
      const error = await wrong(testClient(mock.fetch, { retryTimeoutMs })).catch((e) => e);
      expect(error).toBeInstanceOf(NetworkError);
      expect(said(error)).toBe(
        `${FAILED}. IGDB is down, or the query holds a value it cannot read: a text in a list of numbers, a list ` +
          "on a decimal field, or a tag above 2147483647",
      );
    }
  });

  test("the error is the query's, not the one of the row asked in its place", async () => {
    // IGDB gives up on the row after 27 seconds, or a gateway answers for it, and no time is left.
    const late = (answer: Response) => async () => {
      await Bun.sleep(150);
      return answer;
    };
    for (const row of [
      late(apicalypseError(408, "Request Timeout")),
      late(Response.json({ message: "Try later" })),
    ]) {
      const mock = inTurn(failed, failed, row, failed);
      const error = await wrong(testClient(mock.fetch, { retryTimeoutMs: 290 })).catch((e) => e);
      expect(error).toBeInstanceOf(NetworkError);
      expect(said(error)).toBe(FAILED);
      expect(sent(mock.calls)).toBe("query query row");
    }
  });

  test("a 500 that is not IGDB's own says nothing of the query, which is sent again", async () => {
    const gateway = () => Response.json({ message: "Internal server error" }, { status: 500 });
    const html = () => new Response("<h1>Error</h1>", { status: 500 });
    const mock = inTurn(gateway, html, gateway, html, gateway, html, gateway, () => Response.json([]));
    expect(await wrong(testClient(mock.fetch))).toEqual([]);
    expect(sent(mock.calls)).toBe(`query${" query".repeat(7)}`);
  });

  test("a count asks for one row of its table", async () => {
    const mock = mockFetch((call) => (isProbe(call) ? oneRow() : failed()));
    const count = testClient(mock.fetch, { retryTimeoutMs }).games.where("rating = (80,90)").count();
    await expect((async () => await count)()).rejects.toThrow(`Invalid query on games/count: ${REASON}`);
    expect(paths(mock.calls).slice(0, 3)).toEqual(["games/count", "games/count", "games"]);
  });

  test("a search is compared with another search, which can be down alone", async () => {
    const mock = mockFetch((call) => (call.body.includes("search") ? failed() : oneRow()));
    const zelda = testClient(mock.fetch, { retryTimeoutMs: 550 }).games.search("zelda").where("id > 1");
    const error = await zelda.catch((e) => e);
    expect(error).toBeInstanceOf(NetworkError);
    expect(said(error)).toBe(FAILED);
    expect(mock.calls.filter(isProbe)).toHaveLength(0);
    expect(mock.calls.map((call) => call.body).slice(0, 4)).toEqual([
      'search "zelda"; where id > 1;',
      'search "zelda"; where id > 1;',
      'search "mario"; limit 1;',
      'search "zelda"; where id > 1;',
    ]);
  });

  /** A wrong query and seven good ones, sent together to an IGDB that gives these answers for one row. */
  const together = async (
    rowAnswers: (() => Response)[] = [],
    heavy?: (call: Call) => Response | undefined,
  ) => {
    const mock = mockFetch((call) => {
      if (isProbe(call)) return (rowAnswers.shift() ?? oneRow)();
      return call.body.includes('("167")') ? failed() : Response.json(idsIn(call).map((id) => ({ id })));
    }, heavy);
    const igdb = testClient(mock.fetch, { batchWindowMs: 400, retryTimeoutMs });
    let left = 0;
    const [error, ...rows] = await Promise.all([
      wrong(igdb).catch((e) => e),
      ...range(1, 7).map(async (id) => {
        const found = await igdb.platforms.where(`id = ${id}`);
        left = Math.max(left, mock.calls.length);
        return found;
      }),
    ]);
    expect(said(error)).toBe(`Invalid query on games: ${REASON}`);
    expect(rows).toEqual(range(1, 7).map((id) => [{ id }]));
    const blocks = mock.calls
      .filter((call) => call.body.includes('("167")'))
      .map((call) => call.body.split("\n").length);
    return { blocks, left };
  };

  test("a batch is cut in halves at its third failure, then the query alone is given its six", async () => {
    const { blocks, left } = await together();
    expect(blocks).toEqual([8, 8, 8, 4, 2, 1, 1, 1, 1, 1, 1]);
    // The others are answered as soon as they leave without it.
    expect(left).toBeLessThanOrEqual(11);
  });

  test("one row that fails delays the cut of a batch, and loses none of its good queries", async () => {
    const down = () => Response.json({ message: "Service Unavailable" }, { status: 503 });
    for (const fails of [failed, down]) {
      const { blocks } = await together([fails]);
      expect(blocks).toEqual([8, 8, 8, 8, 8, 4, 2, 1, 1, 1, 1, 1, 1]);
    }
  });

  test("a half that is then too heavy still knows that IGDB fails on it: its own are cut at once", async () => {
    const heavy = ({ body }: Call) =>
      body.includes('("167")') && body.split("\n").length === 4
        ? apicalypseError(413, "Payload Too Large", "Response exceeds 10MB limit.")
        : undefined;
    expect((await together([], heavy)).blocks).toEqual([8, 8, 8, 4, 2, 1, 1, 1, 1, 1, 1]);
  });

  test("a batch makes none of its queries wait for the one whose table is down", async () => {
    random.mockReturnValue(0.25);
    try {
      const start = Date.now();
      const mock = mockFetch((call) => {
        const down = call.url.endsWith("/platforms") && !isProbe(call) && Date.now() < start + 20_000;
        return down ? failed() : oneRow();
      });
      const igdb = testClient(mock.fetch, { batchWindowMs: 400, retryTimeoutMs: 5 * MINUTE });
      const answered = async (query: PromiseLike<unknown>) => {
        expect(await query).toEqual([{ id: 1 }]);
        return Date.now() - start;
      };
      const [platforms, ...others] = await Promise.all([
        answered(igdb.platforms.where((p) => p.generation.eq(8))),
        ...range(1, 7).map((id) => answered(igdb.genres.where((g) => g.id.gte(id)))),
      ]);
      expect(paths(mock.calls)[0]).toBe("multiquery");
      expect(Math.max(...others)).toBeLessThan(3_000);
      expect(platforms).toBeWithin(20_000, 25_000);
    } finally {
      random.mockReturnValue(0);
    }
  });

  test("a page that goes on, in a batch with a query that IGDB cannot read, does not clear it", async () => {
    const mock = mockFetch((call) => {
      if (isProbe(call)) return oneRow();
      return call.body.includes('("167")') ? failed() : Response.json([{ id: 501 }]);
    });
    const igdb = testClient(mock.fetch, { batchWindowMs: 400, retryTimeoutMs });
    const page = igdb.games.where("id > 500").with({ proven: true });
    const [error, rows] = await Promise.all([wrong(igdb).catch((e) => e), page]);
    expect(said(error)).toBe(`Invalid query on games: ${REASON}`);
    expect(rows).toEqual([{ id: 501 }]);
    expect(paths(mock.calls)[0]).toBe("multiquery");
  });

  test("a multiquery written by hand is given six too: nobody cuts it in halves", async () => {
    const mock = mockFetch(oneRow, failed);
    const body = 'query games "a" { fields name; where platforms = ("167"); };';
    await expect(testClient(mock.fetch, { retryTimeoutMs }).raw("multiquery", body)).rejects.toThrow(
      `Invalid query on multiquery: ${REASON}`,
    );
    expect(sent(mock.calls)).toBe("query query row query row query row query row query");
  });

  test("a page of igdb-kit's own is refused whole, not read in halves", async () => {
    const mock = mockFetch((call) => (isProbe(call) ? oneRow() : failed()));
    const pages = testClient(mock.fetch, { retryTimeoutMs })
      .games.where('tags = ("1")')
      .findByIds(range(1, 400));
    await expect(pages.execute()).rejects.toBeInstanceOf(QueryError);
    expect(mock.calls.filter((call) => !isProbe(call)).map((call) => idsIn(call).length)).toEqual(
      Array.from({ length: 6 }, () => 400),
    );
  });

  test("a long reading is never given up for a query that IGDB has answered so far", async () => {
    const rows = (call: Call) => {
      const [, after = "-1"] = call.body.match(/id > (-?\d+)/) ?? [];
      const [, limit = "10"] = call.body.match(/limit (\d+)/) ?? [];
      const [, offset = "0"] = call.body.match(/offset (\d+)/) ?? [];
      const listed = idsIn(call);
      const ids = listed.length > 0 ? listed : range(Math.max(1, Number(after) + 1), 1_200);
      return ids.slice(Number(offset), Number(offset) + Number(limit)).map((id) => ({ id }));
    };
    // Of a filter written as a text, which only the first page can prove right.
    const games = (igdb: IGDBClient) => igdb.games.where("game_type = 0");
    const readings: Record<string, (igdb: IGDBClient) => AsyncIterable<{ id: number }[] | { id: number }>> = {
      "iterate()": (igdb) => games(igdb).iterate(),
      "sync()": (igdb) => games(igdb).sync(),
      "sync({ ids })": (igdb) => games(igdb).sync({ ids: range(1, 1_200) }),
    };
    for (const read of Object.values(readings)) {
      let failures = 0;
      const mock = mockFetch((call) => {
        if (isProbe(call)) return oneRow();
        if (call.url.endsWith("/count")) return Response.json({ count: 1_200 });
        const page = rows(call);
        return page.some(({ id }) => id > 1_000) && failures++ < 9 ? failed() : Response.json(page);
      });
      const ids: number[] = [];
      for await (const some of read(testClient(mock.fetch))) ids.push(...[some].flat().map(({ id }) => id));
      expect(ids).toEqual(range(1, 1_200));
      expect(failures).toBeGreaterThan(9);
      expect(mock.calls.filter(isProbe)).toHaveLength(0);
      // Its first page is judged as any query.
      const first = mockFetch((call) => {
        if (call.url.endsWith("/count")) return Response.json({ count: 1_200 });
        return isProbe(call) ? oneRow() : failed();
      });
      const never = async () => {
        for await (const _ of read(testClient(first.fetch, { retryTimeoutMs })));
      };
      await expect(never()).rejects.toBeInstanceOf(QueryError);
    }
  });
});

describe("another refusal while the query is in doubt", () => {
  test("credentials refused are an AuthError, and too many requests a RateLimitError", async () => {
    const refused = () => Response.json({ message: "Authorization Failure" }, { status: 401 });
    const tokens = testClient(inTurn(failed, refused).fetch);
    await expect(wrong(tokens).execute()).rejects.toBeInstanceOf(AuthError);
    const waits = inTurn(failed, () => apicalypseError(429, "Too Many Requests"));
    const limited = testClient(waits.fetch, { retryTimeoutMs: 250 });
    await expect(wrong(limited).execute()).rejects.toBeInstanceOf(RateLimitError);
  });
});
