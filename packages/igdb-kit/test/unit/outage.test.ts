import { afterAll, beforeAll, describe, expect, type Mock, spyOn, test } from "bun:test";
import {
  AuthError,
  ExternalGameSource,
  type IGDBClient,
  IGDBError,
  NetworkError,
  type RequestLog,
} from "../../src";
import {
  apicalypseError,
  type Call,
  endpointTimedOut,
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
