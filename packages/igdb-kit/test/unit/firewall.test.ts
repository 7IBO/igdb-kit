import { afterEach, describe, expect, spyOn, test } from "bun:test";
import {
  AuthError,
  type AuthErrorInfo,
  createIGDB,
  type IGDBClient,
  type IGDBServerClientOptions,
  type Limiter,
  LocalLimiter,
  NetworkError,
  type Priority,
  QueryError,
  RateLimitError,
  type RequestLog,
} from "../../src";
import { igdbProxy, type ProxyOptions } from "../../src/proxy";
import { apicalypseError, type Call, fastPauses, mockFetch, noAnswer, testClient } from "./helpers";

/** Some of the texts that IGDB's firewall takes for an attack. */
const ATTACK = /<svg>|onclick=|\.\.\//;
/** The whole of its answer. */
const forbidden = () => Response.json({ message: "Forbidden" }, { status: 403 });
const said =
  'A firewall refuses this query: it takes texts such as "<svg>", "onclick=" or "../" for an attack';

const pathOf = (url: string) => url.split(/\/v4\/|\/igdb\//)[1];
const isRow = (body: string) => body === "limit 1;" || body === 'search "mario"; limit 1;';
/** What left, in order: the path of a query, `row of …` for one row of a table. */
const sent = (calls: Pick<Call, "url" | "body">[]) =>
  calls.map(({ url, body }) => `${isRow(body) ? "row of " : ""}${pathOf(url)}`);
const oneRow = () => Response.json([{ id: 1 }]);

/** IGDB behind its firewall, which refuses a multiquery for one of its queries. */
const guarded = (row: (call: Call) => Response | Promise<Response> = oneRow, attack = ATTACK) =>
  mockFetch((call) => {
    if (isRow(call.body)) return row(call);
    if (attack.test(call.body)) return forbidden();
    if (call.url.endsWith("/count")) return Response.json({ count: 3 });
    return Response.json([{ id: 7, name: call.body.match(/"([^"]+)"/)?.[1] ?? "Found" }]);
  });

/** What refuses every query with a 403 and this body, and answers one row. */
const refusing = (body: string) =>
  mockFetch((call) => (isRow(call.body) ? oneRow() : new Response(body, { status: 403 })));

/** A client, and what its hooks heard. */
function setup(fetch: typeof globalThis.fetch, options: Partial<IGDBServerClientOptions> = {}) {
  const alerts: AuthErrorInfo[] = [];
  const requests: RequestLog[] = [];
  let retries = 0;
  const hooks = {
    onAuthError: (info: AuthErrorInfo) => alerts.push(info),
    onRequest: (info: RequestLog) => requests.push(info),
    onRetry: () => retries++,
  };
  const igdb = testClient(fetch, { hooks, ...options });
  return { igdb, alerts, requests, retries: () => retries };
}

let clock: { mockRestore(): void } | undefined;
/** Stops the clock now. What it gives moves it on. */
function stopClock() {
  let at = Date.now();
  clock = spyOn(Date, "now").mockImplementation(() => at);
  return (ms: number) => {
    at += ms;
  };
}
afterEach(() => clock?.mockRestore());

const thrownBy = (call: PromiseLike<unknown>): Promise<unknown> =>
  Promise.resolve(call).then(
    () => "nothing",
    (error: unknown) => error,
  );
const named = (igdb: IGDBClient, text: string) =>
  igdb.games
    .select("name")
    .where((g) => g.name.contains(text))
    .limit(5);

describe("a text that IGDB's firewall refuses", () => {
  const drain = async (rows: AsyncIterable<unknown>) => {
    for await (const _ of rows);
  };
  const calls: Record<string, [(igdb: IGDBClient) => PromiseLike<unknown>, string[]]> = {
    "in a filter": [(igdb) => named(igdb, "<svg>"), ["games", "row of games"]],
    "in a filter written as a text": [
      (igdb) => igdb.games.where('name ~ *"<svg>"*').limit(5),
      ["games", "row of games"],
    ],
    "in a search": [(igdb) => igdb.games.search("<svg>").limit(5), ["games", "row of games"]],
    "in a count": [
      (igdb) => igdb.games.where((g) => g.name.contains("<svg>")).count(),
      ["games/count", "row of games"],
    ],
    "in a list with its total": [(igdb) => named(igdb, "<svg>").withCount(), ["games", "row of games"]],
    "in pages": [
      (igdb) => drain(igdb.games.where((g) => g.name.contains("<svg>")).iterate()),
      ["games", "row of games"],
    ],
    "in a studio's name": [
      (igdb) => igdb.games.where((g) => g.developedBy("<svg>")).limit(5),
      ["companies", "row of companies"],
    ],
    "in raw()": [
      (igdb) => igdb.raw("companies", 'fields name; where name = "../";'),
      ["companies", "row of companies"],
    ],
    "in a multiquery of one's own": [
      (igdb) => igdb.raw("multiquery", 'query games "mine" { where name = "onclick=1"; };'),
      ["multiquery", "row of games"],
    ],
  };
  for (const [name, [call, requests]] of Object.entries(calls))
    test(`${name} is a QueryError that says so, once one row has come`, async () => {
      const mock = guarded();
      const { igdb, alerts, retries, requests: heard } = setup(mock.fetch);
      const error = await thrownBy(call(igdb));
      const [path = ""] = requests;
      expect(error).toBeInstanceOf(QueryError);
      expect(error).toMatchObject({
        message: `Forbidden on ${path}: Forbidden. ${said}`,
        status: 403,
        endpoint: path,
        query: mock.calls[0]?.body,
        details: [],
      });
      expect(sent(mock.calls)).toEqual(requests);
      expect(heard.map(({ path, status, attempt }) => [path, status, attempt])).toEqual([
        [path, 403, 1],
        [path.replace("/count", "").replace("multiquery", "games"), 200, 2],
      ]);
      // The key is fine, and nothing was waited for.
      expect(alerts).toEqual([]);
      expect(retries()).toBe(0);
    });

  test("the row of a search is a search: it can be the only part of IGDB that is closed", async () => {
    const mock = guarded();
    await thrownBy(setup(mock.fetch).igdb.games.search("<svg>").limit(5));
    expect(mock.calls[1]?.body).toBe('search "mario"; limit 1;');
  });

  test("one row is asked for without any retry too, and once the caller has gone, nothing", async () => {
    const mock = guarded();
    const once = setup(mock.fetch, { retryTimeoutMs: 0 }).igdb;
    expect(await thrownBy(named(once, "<svg>"))).toBeInstanceOf(QueryError);

    const visit = new AbortController();
    const slow = guarded(() => {
      visit.abort(new Error("the visitor left"));
      return oneRow();
    });
    const query = named(setup(slow.fetch).igdb, "<svg>");
    expect(await thrownBy(query.execute({ signal: visit.signal }))).toMatchObject({
      message: "the visitor left",
    });
    expect(sent(slow.calls)).toEqual(["games", "row of games"]);
  });

  test("one row is enough for ten seconds, and nothing is kept in the cache", async () => {
    const wait = stopClock();
    const mock = guarded();
    const { igdb } = setup(mock.fetch, { cacheTtlMs: 60_000 });
    const requests = async (text: string) => {
      const before = mock.calls.length;
      expect(await thrownBy(named(igdb, text))).toMatchObject({
        name: "QueryError",
        message: `Forbidden on games: Forbidden. ${said}`,
      });
      return sent(mock.calls.slice(before));
    };
    expect(await requests("<svg>")).toEqual(["games", "row of games"]);
    wait(9_999);
    for (const text of ["<svg>", "../"]) expect(await requests(text)).toEqual(["games"]);
    wait(1);
    expect(await requests("<svg>")).toEqual(["games", "row of games"]);
  });

  test("a silent row is waited for no longer than five seconds without any retry", async () => {
    const timeout = spyOn(AbortSignal, "timeout");
    try {
      for (const [retryTimeoutMs, waited] of [
        [0, 5_000],
        [30_000, 45_000],
      ]) {
        timeout.mockClear();
        await thrownBy(named(setup(guarded().fetch, { retryTimeoutMs }).igdb, "<svg>"));
        // The query, then the row. The token asks for no time of its own here.
        expect(timeout.mock.calls.map(([ms]) => ms).slice(-2)).toEqual([45_000, waited as number]);
      }
    } finally {
      timeout.mockRestore();
    }
  });

  test("so it is when the row is refused with a reason: the key was read", async () => {
    const mock = guarded(() => apicalypseError(403, "Forbidden", "Not available in your API tier"));
    const { igdb, alerts } = setup(mock.fetch);
    expect(await thrownBy(named(igdb, "<svg>"))).toMatchObject({
      name: "QueryError",
      message: `Forbidden on games: Forbidden. ${said}`,
    });
    expect(sent(mock.calls)).toEqual(["games", "row of games"]);
    expect(alerts).toEqual([]);
  });

  describe("while IGDB is hard to reach", () => {
    fastPauses();

    test("stays so: one row is asked for until it comes", async () => {
      const outages: Record<string, () => Response | Promise<Response>> = {
        "too many requests": () => apicalypseError(429, "Too Many Requests"),
        "a 500 of its own": () => apicalypseError(500, "Internal Server Error", "Unexpected Server Error"),
        "a gateway": () => new Response("", { status: 502 }),
        "too long to answer": () => apicalypseError(408, "Request Timeout"),
        "no connection": () => Promise.reject(new TypeError("fetch failed")),
        "a token at its end": () => Response.json({ message: "Authorization Failure" }, { status: 401 }),
      };
      for (const [name, outage] of Object.entries(outages)) {
        // A token is renewed once.
        const answers = Array.from({ length: name === "a token at its end" ? 1 : 3 }, () => outage);
        const mock = guarded(() => (answers.shift() ?? oneRow)());
        const { igdb, alerts } = setup(mock.fetch, { retryTimeoutMs: undefined });
        const rows = answers.length + 1;
        expect(await thrownBy(named(igdb, "<svg>"))).toMatchObject({ name: "QueryError", status: 403 });
        expect(sent(mock.calls)).toEqual(["games", ...Array.from({ length: rows }, () => "row of games")]);
        expect(alerts).toEqual([]);
      }
    });

    test("is not known when no row comes: the error is the outage's", async () => {
      for (const [outage, message] of [
        [
          () => apicalypseError(500, "Internal Server Error", "Unexpected Server Error"),
          "IGDB server error 500 on games: Internal Server Error: Unexpected Server Error",
        ],
        [() => new Response("", { status: 503 }), "IGDB server error 503 on games: HTTP 503"],
      ] as const) {
        const mock = guarded(outage);
        const { igdb, alerts } = setup(mock.fetch, { retryTimeoutMs: 2_000 });
        const error = await thrownBy(igdb.games.where('name ~ *"<svg>"*').limit(5));
        expect(error).toBeInstanceOf(NetworkError);
        expect(error).toMatchObject({ message });
        expect(alerts).toEqual([]);
      }
    });

    test("nor when the row gets what tells nothing: an error that can be tried again, and no alert", async () => {
      for (const retryTimeoutMs of [0, 2_000])
        for (const [answer, status] of [
          [() => apicalypseError(408, "Request Timeout"), 408],
          [() => Response.json({ hello: "world" }), 200],
        ] as const) {
          const mock = guarded(answer);
          const { igdb, alerts } = setup(mock.fetch, { retryTimeoutMs });
          const error = await thrownBy(named(igdb, "<svg>"));
          expect(error).toBeInstanceOf(NetworkError);
          expect(error).toMatchObject({
            status,
            endpoint: "games",
            query: mock.calls[0]?.body,
            message:
              "Forbidden on games: Forbidden. IGDB then gave no row to tell whether it refuses the key " +
              "or the query",
          });
          expect(alerts).toEqual([]);
        }
    });

    test("nor when the key has no request left: that is what the error says", async () => {
      const { igdb, alerts } = setup(guarded(() => apicalypseError(429, "Too Many Requests")).fetch, {
        retryTimeoutMs: 2_000,
      });
      expect(await thrownBy(named(igdb, "<svg>"))).toBeInstanceOf(RateLimitError);
      expect(alerts).toEqual([]);
    });

    test("waits no longer than usual for the row", async () => {
      const mock = guarded(noAnswer);
      const { igdb } = setup(mock.fetch, { attemptTimeoutMs: 20, retryTimeoutMs: 100 });
      expect(await thrownBy(named(igdb, "<svg>"))).toMatchObject({ name: "NetworkError", timedOut: true });
    });
  });
});

describe("a 403", () => {
  test("without a reason is of a firewall when one row comes, whatever stands there", async () => {
    for (const body of [
      "",
      "Forbidden",
      '{"message":"Forbidden"}',
      '{ "message": "forbidden" }\n',
      "\n<html><title>403 Forbidden</title>Request blocked.\n</html>\n",
    ]) {
      const mock = refusing(body);
      const { igdb, alerts } = setup(mock.fetch);
      const error = await thrownBy(named(igdb, "zelda"));
      expect(error).toBeInstanceOf(QueryError);
      expect((error as Error).message).toEndWith(said);
      expect(sent(mock.calls)).toEqual(["games", "row of games"]);
      expect(alerts).toEqual([]);
    }
  });

  test("with one means that, at once: a proxy of one's own can refuse a visitor", async () => {
    for (const body of [
      '{"error":"sign_in_required"}',
      "Sign in to search",
      '{"message":"Your plan has ended"}',
      '{"message":"Forbidden","reason":"sign in"}',
      '["Forbidden"]',
    ]) {
      const mock = refusing(body);
      const { igdb, alerts } = setup(mock.fetch);
      const error = await thrownBy(named(igdb, "zelda"));
      expect(error).toBeInstanceOf(AuthError);
      expect((error as Error).message).not.toContain("firewall");
      expect(sent(mock.calls)).toEqual(["games"]);
      expect(alerts).toHaveLength(1);
    }
  });

  test("tells what a 401 never needs: that one is of the key, even with no word of why", async () => {
    const mock = mockFetch((call) => (isRow(call.body) ? oneRow() : new Response("", { status: 401 })));
    const { igdb, alerts } = setup(mock.fetch);
    expect(await thrownBy(named(igdb, "zelda"))).toBeInstanceOf(AuthError);
    // The same query again, with a new token.
    expect(sent(mock.calls)).toEqual(["games", "games"]);
    expect(alerts).toHaveLength(1);
  });
});

describe("a key that IGDB refuses with a 403", () => {
  test("is an AuthError once one row is refused too, with one alert", async () => {
    const mock = mockFetch(forbidden);
    const { igdb, alerts, retries } = setup(mock.fetch);
    const error = await thrownBy(named(igdb, "zelda"));
    expect(error).toBeInstanceOf(AuthError);
    expect(error).toMatchObject({
      message: "Forbidden on games: Forbidden",
      status: 403,
      endpoint: "games",
      query: mock.calls[0]?.body,
    });
    expect(sent(mock.calls)).toEqual(["games", "row of games"]);
    expect(alerts).toEqual([{ path: "games", error: error as AuthError, expiresAt: null }]);
    expect(retries()).toBe(0);
  });

  test("so is a token of one's own, for a query as for a text that the firewall refuses", async () => {
    const token = { clientSecret: undefined, accessToken: "mine" } as never;
    const refused = setup(mockFetch(forbidden).fetch, token);
    expect(await thrownBy(named(refused.igdb, "zelda"))).toBeInstanceOf(AuthError);
    expect(refused.alerts).toHaveLength(1);
    const works = setup(guarded().fetch, token);
    expect(await thrownBy(named(works.igdb, "<svg>"))).toBeInstanceOf(QueryError);
    expect(works.alerts).toEqual([]);
  });

  test("fails a batch at once, each of its queries with the same error", async () => {
    const mock = mockFetch(forbidden, forbidden);
    const { igdb, alerts } = setup(mock.fetch);
    const errors = await Promise.all(["a", "b", "c", "d"].map((text) => thrownBy(named(igdb, text))));
    expect(errors.every((error) => error instanceof AuthError)).toBe(true);
    expect(sent(mock.calls)).toEqual(["multiquery", "row of games"]);
    expect(alerts).toHaveLength(1);
  });

  test("just after a firewall refused a text is known at the next row, ten seconds later at most", async () => {
    const wait = stopClock();
    let works = true;
    const mock = guarded(() => (works ? oneRow() : forbidden()), /./);
    const { igdb, alerts } = setup(mock.fetch);
    expect(await thrownBy(named(igdb, "<svg>"))).toBeInstanceOf(QueryError);
    works = false;
    wait(9_999);
    expect(await thrownBy(named(igdb, "zelda"))).toBeInstanceOf(QueryError);
    wait(1);
    expect(await thrownBy(named(igdb, "zelda"))).toBeInstanceOf(AuthError);
    expect(alerts).toHaveLength(1);
  });

  test("is known at once for the webhooks, which hold no text of a visitor", async () => {
    const mock = mockFetch(forbidden);
    const { igdb, alerts } = setup(mock.fetch);
    const hook = { url: "https://x.test/h", secret: "s", operation: "create" } as const;
    for (const call of [igdb.webhooks.register("games", hook), igdb.webhooks.list()])
      expect(await thrownBy(call)).toBeInstanceOf(AuthError);
    expect(sent(mock.calls)).toEqual(["games/webhooks", "webhooks"]);
    expect(alerts).toHaveLength(2);
  });
});

describe("queries sent together, one of them refused by the firewall", () => {
  /** The queries of ten visitors at once, some of whom typed an attack. */
  async function visitors(texts: string[], mock = guarded()) {
    const { igdb, alerts } = setup(mock.fetch);
    const ends = await Promise.all(
      texts.map((text) =>
        named(igdb, text).then(
          (rows) => rows[0]?.name,
          (error: unknown) => (error instanceof QueryError ? error.message : error),
        ),
      ),
    );
    return { ends, alerts, requests: sent(mock.calls), calls: mock.calls };
  }
  const refused = `Forbidden on games: Forbidden. ${said}`;
  /** The texts of a multiquery. */
  const blocksOf = (call: Call | undefined) =>
    [...(call?.body.matchAll(/~ \*"([^"]*)"/g) ?? [])].map(([, text]) => text);

  test("fails alone, wherever it stands: after one row, the others go again together", async () => {
    for (let place = 0; place < 10; place++) {
      const texts = Array.from({ length: 10 }, (_, i) => (i === place ? "<svg>" : `game ${i}`));
      const { ends, alerts, requests } = await visitors(texts);
      expect(ends).toEqual(texts.map((text) => (text === "<svg>" ? refused : text)));
      expect(alerts).toEqual([]);
      expect(requests).toEqual(["multiquery", "row of games", "multiquery", "games"]);
    }
  });

  test("so do several, and a text that only looks like one is answered, alone", async () => {
    const texts = ["<svg>", "a", "Fate/stay night", "../", "b", "onclick=x"];
    const { ends, requests, calls } = await visitors(texts);
    expect(ends).toEqual([refused, "a", "Fate/stay night", refused, "b", refused]);
    expect(requests).toEqual(["multiquery", "row of games", "multiquery", ...Array(4).fill("games")]);
    expect(blocksOf(calls[2])).toEqual(["a", "b"]);
  });

  test("what looks like one is what every text it was seen to refuse holds, in a text of the query", async () => {
    const odd = ["<svg", "onclick=1", "/etc/passwd", "..\\\\", "%3cscript", "%2E%2E", 'say \\"<b>\\"'];
    const plain = ["zelda", "100%", "final%fantasy%10", "game 3", "a > b", 'say \\"hi'];
    const filters = [...odd, ...plain].map((text) => `name = "${text}" & id != 3`);
    const mock = guarded(oneRow, /sesame/);
    const { igdb } = setup(mock.fetch);
    const ask = (filter: string) => thrownBy(igdb.games.where(filter).limit(5));
    await ask('name = "sesame"');
    for (const [i, filter] of filters.entries()) {
      mock.calls.length = 0;
      await Promise.all([ask(filter), ask("id = 1"), ask("id = 2")]);
      const apart = i < odd.length || filter.includes("\\");
      expect([filter, sent(mock.calls)]).toEqual([filter, apart ? ["multiquery", "games"] : ["multiquery"]]);
    }
  });

  test("is found in halves when nothing gives it away: one row for them all", async () => {
    const { ends, requests } = await visitors(["sesame", "a", "b", "c"], guarded(oneRow, /sesame/));
    expect(ends).toEqual([refused, "a", "b", "c"]);
    expect(requests).toEqual(["multiquery", "row of games", "multiquery", "multiquery", "games", "games"]);
    // And when another looks like it.
    const both = await visitors(["Fate/stay night", "sesame", "a"], guarded(oneRow, /sesame/));
    expect(both.ends).toEqual(["Fate/stay night", refused, "a"]);
  });

  test("for ten seconds more, what looks like one goes apart from the start, after the others", async () => {
    const wait = stopClock();
    const heard: Priority[] = [];
    const limiter: Limiter = {
      acquire: async ({ priority = "interactive" } = {}) => {
        heard.push(priority);
        return () => {};
      },
      reportRateLimited: () => {},
    };
    const mock = guarded();
    const { igdb } = setup(mock.fetch, { limiter });
    const moment = async (texts: string[]) => {
      mock.calls.length = heard.length = 0;
      await Promise.all(texts.map((text) => thrownBy(named(igdb, text))));
      return sent(mock.calls).map((request, i) => `${request}, ${heard[i]}`);
    };
    const first = ["multiquery, interactive", "row of games, interactive", "multiquery, interactive"];
    expect(await moment(["<svg>", "a", "b"])).toEqual([...first, "games, background"]);
    wait(9_999);
    expect(await moment(["Fate/stay night", "c", "../"])).toEqual([
      "games, interactive",
      "games, background",
      "games, background",
    ]);
    // Each refusal starts the ten seconds again. A row asked for then goes before all that waits apart.
    wait(9_999);
    expect(await moment(["d", "<svg>", "e"])).toEqual([
      "multiquery, interactive",
      "games, background",
      "row of games, interactive",
    ]);
    wait(10_000);
    expect(await moment(["f", "Fate/zero"])).toEqual(["multiquery, interactive"]);
    expect(await moment(["<svg>", "g", "h"])).toEqual([...first, "games, background"]);
  });

  test("so is another fault of one of them, found on the way", async () => {
    const { igdb } = setup(
      mockFetch((call) => {
        if (isRow(call.body)) return oneRow();
        if (ATTACK.test(call.body)) return forbidden();
        if (call.body.includes("naem")) return apicalypseError(400, "Syntax Error", "Invalid field naem");
        return Response.json([{ id: 7 }]);
      }).fetch,
    );
    const ends = await Promise.all(
      ['name = "<svg>"', "naem = 1", "id = 7", "id = 8"].map((filter) =>
        thrownBy(igdb.games.where(filter).limit(5)),
      ),
    );
    expect(ends.map((end) => (end instanceof QueryError ? end.status : end))).toEqual([
      403,
      400,
      "nothing",
      "nothing",
    ]);
  });
});

describe("through a proxy", () => {
  const ORIGIN = "https://app.example";
  /** A page's client, and what its requests are answered. */
  function page(answer: (request: Request) => Response | Promise<Response>) {
    const calls: { url: string; body: string }[] = [];
    const answers: { status: number; body: string }[] = [];
    const alerts: AuthErrorInfo[] = [];
    const igdb = createIGDB({
      proxyUrl: "/api/igdb",
      limiter: new LocalLimiter({ requestsPerSecond: 1000, maxConcurrent: 1000, rateLimitPauseMs: 1 }),
      hooks: { onAuthError: (info) => alerts.push(info) },
      fetch: (async (input: string, init?: RequestInit) => {
        const url = `${ORIGIN}${input}`;
        calls.push({ url, body: String(init?.body) });
        const response = await answer(new Request(url, init));
        answers.push({ status: response.status, body: await response.clone().text() });
        return response;
      }) as typeof fetch,
    });
    return { igdb, calls, answers, alerts };
  }
  const throughKit = (mock = guarded(), options: Omit<ProxyOptions, "igdb"> = {}) => {
    const server = setup(mock.fetch);
    return { server, mock, ...page(igdbProxy({ igdb: server.igdb, ...options })) };
  };

  test("igdbProxy says why, in a sentence of its own", async () => {
    const { igdb, calls, answers, alerts, server } = throughKit();
    const error = await thrownBy(named(igdb, "<svg>"));
    expect(error).toBeInstanceOf(QueryError);
    expect(error).toMatchObject({
      message: `Invalid query on games: Forbidden: ${said}`,
      status: 403,
      endpoint: "games",
    });
    expect(answers).toEqual([
      { status: 403, body: JSON.stringify([{ title: "Forbidden", status: 403, cause: said }]) },
    ]);
    // The server has asked for the row: the page does not.
    expect(sent(calls)).toEqual(["games"]);
    expect([alerts, server.alerts]).toEqual([[], []]);
  });

  test("igdbProxy passes on no word of the server that refused", async () => {
    for (const [body, message] of [
      ["<h1>waf-7.internal</h1>", `Invalid query on games: Forbidden: ${said}`],
      [
        '{"message":"waf-7.internal"}',
        "Authentication failed on games: The proxy's Twitch credentials were refused",
      ],
    ] as const) {
      const mock = refusing(body);
      const { igdb, answers } = throughKit(mock);
      expect(await thrownBy(named(igdb, "zelda"))).toMatchObject({ message });
      expect(answers.map((answer) => answer.body).join()).not.toContain("internal");
    }
  });

  test("igdbProxy says so of the firewall alone, and lets the page of another site read it", async () => {
    const tooMany = [{ title: "Forbidden", status: 403, cause: "Request limit to high" }];
    const mock = mockFetch(({ body }) =>
      isRow(body)
        ? oneRow()
        : body.includes("limit 501")
          ? Response.json(tooMany, { status: 403 })
          : forbidden(),
    );
    const { igdb } = setup(mock.fetch);
    const proxy = igdbProxy({ igdb, maxLimit: 1000, allowOrigin: ORIGIN });
    const ask = async (body: string) => {
      const request = { method: "POST", body, headers: { origin: ORIGIN } };
      const response = await proxy(new Request(`${ORIGIN}/api/igdb/games`, request));
      expect(response.headers.get("access-control-allow-origin")).toBe(ORIGIN);
      return { status: response.status, body: await response.json() };
    };
    expect(await ask("limit 501;")).toEqual({ status: 403, body: tooMany });
    expect(await ask('where name = "<svg>";')).toEqual({
      status: 403,
      body: [{ title: "Forbidden", status: 403, cause: said }],
    });
  });

  test("a server of another version can word the end otherwise: the page cuts its batch all the same", async () => {
    const cause = "A firewall refuses this query, says a later version";
    const { igdb, calls } = page(async (request) => {
      const body = await request.text();
      if (ATTACK.test(body))
        return Response.json([{ title: "Forbidden", status: 403, cause }], { status: 403 });
      return Response.json([{ id: 1 }]);
    });
    const ends = await Promise.all(["<svg>", "a"].map((text) => thrownBy(named(igdb, text))));
    expect(ends).toMatchObject([{ message: `Invalid query on games: Forbidden: ${cause}` }, "nothing"]);
    expect(sent(calls)).toEqual(["multiquery", "games", "games"]);
  });

  test("the page cuts its own batch: the queries of the others are answered", async () => {
    const texts = ["<svg>", "a", "b", "c"];
    const { igdb, calls, alerts, mock } = throughKit();
    const ends = await Promise.all(texts.map((text) => thrownBy(named(igdb, text))));
    expect(ends.map((end) => (end instanceof QueryError ? end.message : end))).toEqual([
      `Invalid query on games: Forbidden: ${said}`,
      "nothing",
      "nothing",
      "nothing",
    ]);
    expect(sent(calls)).toEqual(["multiquery", "multiquery", "games"]);
    expect(sent(mock.calls)).toEqual(["multiquery", "row of games", "multiquery", "games"]);
    expect(alerts).toEqual([]);
  });

  test("a visitor that authorize() refuses is no attack: a batch fails at once", async () => {
    const { igdb, calls } = throughKit(guarded(), { authorize: () => false });
    const ends = await Promise.all(["a", "b"].map((text) => thrownBy(named(igdb, text))));
    for (const end of ends)
      expect(end).toMatchObject({ name: "QueryError", message: expect.stringMatching(/: Not authorized$/) });
    expect(sent(calls)).toEqual(["multiquery"]);
  });

  test("a key refused on the server stays an AuthError in the page", async () => {
    const { igdb, calls, alerts, server } = throughKit(mockFetch(forbidden, forbidden));
    const ends = await Promise.all(["a", "b"].map((text) => thrownBy(named(igdb, text))));
    expect(ends.every((end) => end instanceof AuthError)).toBe(true);
    expect(sent(calls)).toEqual(["multiquery"]);
    expect([alerts.length, server.alerts.length]).toEqual([1, 1]);
  });

  test("a proxy that is not igdb-kit's gives IGDB's own answers: the page tells them apart", async () => {
    const mock = guarded();
    const own = page(async (request) =>
      mock.fetch(`https://api.igdb.com/v4/${pathOf(request.url)}`, {
        method: "POST",
        body: await request.text(),
      }),
    );
    const texts = ["<svg>", "a"];
    const ends = await Promise.all(texts.map((text) => thrownBy(named(own.igdb, text))));
    expect(ends).toEqual([expect.any(QueryError), "nothing"]);
    expect(ends[0]).toMatchObject({ message: `Forbidden on games: Forbidden. ${said}` });
    expect(own.alerts).toEqual([]);
    const closed = page(forbidden);
    expect(await thrownBy(named(closed.igdb, "a"))).toBeInstanceOf(AuthError);
    expect(sent(closed.calls)).toEqual(["games", "row of games"]);
    expect(closed.alerts).toHaveLength(1);
  });
});
