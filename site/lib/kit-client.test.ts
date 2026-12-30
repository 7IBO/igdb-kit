// The docs server's clients. The docs key is shared by every visitor: what
// one of them does must not take it from the others.
import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import type { IGDBClient } from "../../packages/igdb-kit/src/index.ts";
import { GET as health } from "../app/api/health/route";
import { POST as checkKey } from "../app/api/key/route";
import { GET as readNames } from "../app/api/names/route";
import { POST } from "../app/api/query/route";
import { POST as runExample } from "../app/api/run/[demo]/route";
import { pretend } from "../scripts/hand-run.ts";
import { answer, CHECKED_MS, docsKeyTaken, KEY_REFUSED, REFUSED_MS, runClient } from "./kit-client";
import { CACHED, KEPT } from "./ways";

const env = { ...process.env };
const NAMES = ["CLIENT_ID", "CLIENT_SECRET", "TWITCH_CLIENT_ID", "VERCEL_GIT_COMMIT_SHA"];
/** The tokens asked of Twitch, whether it refuses the key, and how long IGDB takes to answer. */
let tokens = 0;
let refused = false;
let slow = 0;
/** The status IGDB answers with, when it refuses. */
let status = 200;
let network: ReturnType<typeof spyOn>;

beforeEach(() => {
  Object.assign(process.env, { CLIENT_ID: "docs", CLIENT_SECRET: "docs secret" });
  [tokens, refused, slow, status] = [0, false, 0, 200];
  const fake = async (url: string | URL | Request, init?: RequestInit) => {
    if (String(url).includes("twitch")) {
      tokens++;
      if (refused) return Response.json({ status: 403, message: "invalid client secret" }, { status: 403 });
      return Response.json({ access_token: "token", expires_in: 5_000_000, token_type: "bearer" });
    }
    await new Promise((done, stop) => {
      setTimeout(done, slow);
      init?.signal?.addEventListener("abort", () => stop(init.signal?.reason));
    });
    const rows = String(url).endsWith("/count") ? { count: 1 } : [{ id: 1 }];
    return Response.json(rows, { status, headers: { "x-count": "1" } });
  };
  network = spyOn(globalThis, "fetch").mockImplementation(fake as typeof fetch);
});
afterEach(() => {
  network.mockRestore();
  for (const k of NAMES) {
    if (env[k] === undefined) delete process.env[k];
    else process.env[k] = env[k];
  }
});

const asked = (ip: string, headers: Record<string, string> = {}) =>
  new Request("https://docs.test/api/query", {
    method: "POST",
    headers: { "x-forwarded-for": ip, ...headers },
  });
const key = (n: number | string) => ({ "x-igdb-client-id": `id ${n}`, "x-igdb-client-secret": "secret" });
/** Why the docs server refused a run. */
const why = async (r: Response) => ((await r.json()) as { cause: string }[])[0]?.cause;
/** One request of a run that no cache holds. */
let page = 0;
const read = (c: ReturnType<typeof runClient>) => {
  if (c instanceof Response) throw new Error(`refused: ${c.status}`);
  return c.games.select("name").limit(1).offset(page++);
};

test("a key typed in the page never pushes the docs key out", async () => {
  await read(runClient(asked("192.0.2.1")));
  // Another file of tests can have asked for the token of the docs key before this one.
  tokens = 0;
  await Promise.all(Array.from({ length: 60 }, (_, n) => read(runClient(asked("192.0.2.2", key(n))))));
  expect(tokens).toBe(60);
  await read(runClient(asked("192.0.2.1")));
  expect(tokens).toBe(60);
});

test("Next.js is told to keep nothing of a key: neither its token nor its answers", async () => {
  await read(runClient(asked("192.0.2.12", key("kept nowhere"))));
  const sent = network.mock.calls as [url: string, init?: RequestInit][];
  expect(sent.map(([url]) => new URL(url).host)).toEqual(["id.twitch.tv", "api.igdb.com"]);
  for (const [url, init] of sent) expect([url, init?.cache]).toEqual([url, "no-store"]);
});

test("a run past its time leaves its place to the next one", async () => {
  slow = 60_000;
  const late = Array.from({ length: 30 }, () =>
    read(runClient(asked("192.0.2.3", key("late")), { signal: AbortSignal.timeout(50) })),
  );
  expect((await Promise.allSettled(late)).every((r) => r.status === "rejected")).toBe(true);
  slow = 0;
  const from = performance.now();
  await read(runClient(asked("192.0.2.3", key("late"))));
  // The requests of a second at most, not the 26 that waited before it.
  expect(performance.now() - from).toBeLessThan(2000);
});

test("a run behind too many others is told at once", async () => {
  slow = 60_000;
  const said: Response[] = [];
  const run = (igdb: Exclude<ReturnType<typeof runClient>, Response>) => Promise.resolve(read(igdb));
  for (let i = 0; i < 40; i++)
    Promise.resolve(answer(asked("192.0.2.4", key("busy")), run, { route: "/api/query" })).then((r) =>
      said.push(r),
    );
  await Bun.sleep(100);
  // Four leave in the first second, 32 wait.
  expect(said.map((r) => r.status)).toEqual([503, 503, 503, 503]);
  expect(await why(said[0] as Response)).toStartWith("Many queries are waiting");
});

test("the runs of a visitor are counted, and the refusal says when to come back", async () => {
  const ip = "192.0.2.5";
  for (let i = 0; i < 40; i++) expect(runClient(asked(ip))).not.toBeInstanceOf(Response);
  const no = runClient(asked(ip)) as Response;
  expect(no.status).toBe(429);
  expect(Number(no.headers.get("retry-after"))).toBeGreaterThan(590);
  expect(await why(no)).toBe(
    "40 runs in 10 minutes, the most on the docs key. The next one in 10 minutes, or now with your own key.",
  );
  expect(runClient(asked(ip, key("own")))).not.toBeInstanceOf(Response);
  // The names of an answer are read all the same.
  expect((await names("endpoint=companies&ids=1", ip)).status).toBe(200);
});

/** Asks what rows are called. */
const names = (query: string, ip = "192.0.2.10", headers = {}) =>
  readNames(
    new Request(`https://docs.test/api/names?${query}`, { headers: { "x-forwarded-for": ip, ...headers } }),
  );

test("an id that no row can have is never asked of IGDB, which fails on it", async () => {
  expect((await names("endpoint=companies&ids=2147483648")).status).toBe(400);
  expect(toIgdb()).toBe(0);
  expect((await names("endpoint=companies&ids=7,99999999999")).status).toBe(200);
  const [, init] = network.mock.calls.at(-1) as [string, RequestInit];
  expect(init.body).toContain("where id = (7);");
});

test("another website's request runs nothing", async () => {
  let ran = false;
  const run = async () => {
    ran = true;
  };
  const elsewhere = asked("192.0.2.6", { "sec-fetch-site": "cross-site" });
  const no = await answer(elsewhere, run, { route: "/api/query" });
  expect([no.status, ran, tokens]).toEqual([403, false, 0]);
});

/** Presses Try it on an example, igdb-kit's code or the one by hand. */
const press = async (demo: string, headers = {}, by = "") => {
  const request = new Request(`https://docs.test/api/run/${demo}${by}`, {
    method: "POST",
    headers: { "x-forwarded-for": "192.0.2.7", ...headers },
  });
  const res = await runExample(request, { params: Promise.resolve({ demo }) });
  return (await res.json()) as { data: unknown; sent: { path: string }[]; calls: { cached: boolean }[] };
};
/** The requests to IGDB so far, or to one of its endpoints. */
const toIgdb = (path = "") =>
  network.mock.calls.filter(([url]: unknown[]) => String(url).includes(`igdb.com/v4/${path}`)).length;

test("under its tab, the code by hand is the one that runs", async () => {
  expect((await press("fn-Query.withCount")).data).toEqual({ "page.total": 1, "page.hasMore": false });
  expect((await press("fn-Query.withCount", {}, "?by=hand")).data).toEqual({
    total: 1,
    "data.length < total": false,
  });
});

test("no address runs what every object holds", async () => {
  for (const demo of ["constructor", "__proto__", "fn-constructor", "fn-nothing"])
    for (const by of ["", "?by=hand"]) {
      const request = new Request(`https://docs.test/api/run/${demo}${by}`, { method: "POST" });
      const { status } = await runExample(request, { params: Promise.resolve({ demo }) });
      expect([demo, by, status]).toEqual([demo, by, 404]);
    }
});

test("an example says what its code costs, and is asked once for the visitors that follow", async () => {
  const first = await press("fn-Query.first");
  expect(first.calls.map((c) => c.cached)).toEqual([false]);
  const before = toIgdb();
  expect(await press("fn-Query.first")).toEqual(first);
  expect(toIgdb()).toBe(before);
  // On a visitor's own key nothing is kept: it is asked again, from an empty cache.
  for (const _ of [1, 2])
    expect((await press("fn-Query.first", key("mine"))).calls.map((c) => c.cached)).toEqual([false]);
  expect(toIgdb()).toBe(before + 2);
  // Half a key is no key: this run is one of the docs' own.
  await press("fn-Query.first", { "x-igdb-client-id": "half" });
  expect(toIgdb()).toBe(before + 2);
});

test("an example is asked again five minutes later", async () => {
  const now = Date.now();
  // The limiter keeps the real clock, and with it the turns of the tests that follow.
  const clock = spyOn(Date, "now");
  const after = async (ms: number) => {
    clock.mockImplementation(() => now + ms);
    await press("fn-Query.count", { "x-forwarded-for": "192.0.2.8" });
    return toIgdb("games/count");
  };
  expect([await after(0), await after(299_000), await after(301_000)]).toEqual([1, 1, 2]);
  clock.mockRestore();
});

test("an example that failed is asked again, and the docs' author is told which one", async () => {
  const log = spyOn(console, "error").mockImplementation(() => {});
  status = 400;
  expect(await press("fn-Query.limit")).toHaveProperty("error");
  expect(await press("fn-Query.withCount", key("by hand"), "?by=hand")).toHaveProperty("error");
  expect(await press(CACHED[0] as string, key("cached"))).toHaveProperty("error");
  expect(log.mock.calls.map(([line]: unknown[]) => String(line).split(": ")[0])).toEqual([
    "POST /api/run/fn-Query.limit",
    "POST /api/run/fn-Query.withCount?by=hand",
    `POST /api/run/${CACHED[0]}`,
  ]);
  log.mockRestore();
  status = 200;
  expect(await press("fn-Query.limit")).toHaveProperty("data");
});

test("the examples of cache() find what the run before them kept", async () => {
  for (const demo of CACHED) {
    await press(demo);
    expect([demo, ...(await press(demo)).calls.map((c) => c.cached)]).toEqual([demo, true]);
  }
});

test("the requests of a run stand in the order of the code over them", async () => {
  const { fetch: send } = pretend();
  const slowGames = async (url: string, init: RequestInit) => {
    if (url.endsWith("/games")) await Bun.sleep(20);
    return send(url, init);
  };
  network.mockImplementation(slowGames as typeof fetch);
  // By hand two leave together, and the first is the last answered. igdb-kit groups them in its own order.
  for (const [demo, by] of [
    ["together", "?by=hand"],
    ["match", ""],
  ] as const) {
    const shown = (KEPT[demo]?.sent ?? []).map(({ path }) => path);
    // No game of this IGDB is the one asked for: match() then looks for others.
    const { sent } = await press(demo, {}, by);
    expect([demo, ...sent.slice(0, shown.length).map(({ path }) => path)]).toEqual([demo, ...shown]);
  }
});

/** A query of the form, on what `named()` takes, and its run. */
const query = (values: string[], field = "genres", op = "named") => ({
  state: {
    ...{ endpoint: "games", select: ["name"], sort: null, limit: 1, offset: 0, returns: "list" },
    where: [{ id: 1, field, op, values }],
  },
});
const send = (body: unknown) =>
  POST(new Request("https://docs.test/api/query", { method: "POST", body: JSON.stringify(body) }));

test("a query of a visitor that IGDB refuses is their answer, and nobody else is told", async () => {
  const log = spyOn(console, "error").mockImplementation(() => {});
  status = 400;
  const no = await send(query(["7"], "genres", "any"));
  expect([no.status, await no.json()]).toMatchObject([200, { error: { name: "QueryError", status: 400 } }]);
  // IGDB's firewall refuses it with the 403 of a refused key: the page would say that the docs key is lost.
  status = 200;
  const answers = network.getMockImplementation() as typeof fetch;
  network.mockImplementation((async (url: string, init?: RequestInit) =>
    `${init?.body}`.includes("<svg>")
      ? Response.json({ message: "Forbidden" }, { status: 403 })
      : answers(url, init)) as typeof fetch);
  const attack = await send(query(["<svg>"], "name", "contains"));
  expect([attack.status, await attack.json()]).toMatchObject([
    200,
    { error: { name: "QueryError", status: 403, query: true, message: expect.stringMatching(/firewall/) } },
  ]);
  expect(log.mock.calls).toEqual([]);
  log.mockRestore();
});

test("a query too long, or that names too many values, is refused before it runs", async () => {
  const many = await send(query(Array.from({ length: 21 }, (_, i) => `genre ${i}`)));
  expect([many.status, await why(many)]).toEqual([
    400,
    "A query names 20 values at most here. Give their ids.",
  ]);
  const long = await send(query(["x".repeat(64_000)]));
  expect([long.status, tokens]).toEqual([400, 0]);
  expect((await send("no query")).status).toBe(400);
  // What every object holds is no endpoint, and what reads as an operator is not always one.
  const { state } = query(["Metroid"]);
  for (const endpoint of ["constructor", "__proto__", "toString"])
    expect([endpoint, (await send({ state: { ...state, endpoint } })).status]).toEqual([endpoint, 400]);
  for (const op of [["named"], { toString: 1 }, null])
    expect([op, (await send({ state: { ...state, where: [{ ...state.where[0], op }] } })).status]).toEqual([
      op,
      400,
    ]);
  // An operator that the field has not: the query is wrong, not the docs.
  const odd = await send(query(["Metroid"], "name"));
  expect([odd.status, await odd.json()]).toMatchObject([200, { error: { name: "QueryError" } }]);
});

test("the docs' author is told of their key refused, an example refused and a bug, not of a visitor's query", async () => {
  const log = spyOn(console, "error").mockImplementation(() => {});
  const one = (igdb: IGDBClient) => igdb.games.select("name").limit(1).offset(page++).execute();
  /** The first line of what one run wrote, and its status. */
  const told = async (run = one, headers = {}, ours = false) => {
    log.mockClear();
    const { status } = await answer(asked("192.0.2.30", headers), run, { route: "/api/query", ours });
    return [status, ...log.mock.calls.map(([line]: unknown[]) => String(line).split("\n")[0])];
  };
  const bug = async () => {
    throw new TypeError("Ada is not iterable");
  };
  expect(await told(bug)).toEqual([502, "POST /api/query: TypeError: … is not iterable"]);
  // A query that IGDB refuses, a visitor's then an example of the docs, and a key that Twitch does.
  status = 400;
  expect(await told()).toEqual([200]);
  expect(await told(one, {}, true)).toEqual([200, expect.stringMatching(/^POST \/api\/query: QueryError: /)]);
  // The docs write the query that looks a name up, on a visitor's key too.
  log.mockClear();
  expect((await names("endpoint=companies&ids=9", "192.0.2.33", key("theirs"))).status).toBe(502);
  expect(log.mock.calls).toEqual([[expect.stringMatching(/^GET \/api\/names: QueryError: /)]]);
  [status, refused] = [401, true];
  expect(await told(one, key("refused"))).toEqual([502]);
  const lost = "AuthError: Twitch refused the key (403, invalid client …";
  expect(await told()).toEqual([502, expect.stringContaining(`POST /api/query: ${lost}`)]);
  log.mockClear();
  const eighth = "endpoint=companies&ids=8";
  expect((await names(eighth, "192.0.2.32", key("refused"))).status).toBe(502);
  expect(log.mock.calls).toEqual([]);
  expect((await names(eighth)).status).toBe(502);
  expect(log.mock.calls).toEqual([[expect.stringContaining(`GET /api/names: ${lost}`)]]);
  log.mockRestore();
});

test("a key badly pasted is refused in the words of one that Twitch refuses, and nobody else is told", async () => {
  const log = spyOn(console, "error").mockImplementation(() => {});
  /** What the form of the key reads. */
  const check = async (headers: Record<string, string>) => {
    const res = await checkKey(asked("192.0.2.31", headers));
    return [res.status, await res.json()];
  };
  // A tab, which no key holds: igdb-kit sends nothing.
  const pasted = { "x-igdb-client-id": "id\tid", "x-igdb-client-secret": "secret" };
  expect(await check(pasted)).toEqual([401, { ok: false, message: KEY_REFUSED }]);
  const no = runClient(asked("192.0.2.31", pasted)) as Response;
  expect([no.status, await why(no), tokens]).toEqual([401, KEY_REFUSED, 0]);
  expect(await check(key("mine"))).toEqual([200, { ok: true }]);
  // IGDB can close a key that Twitch still takes.
  status = 403;
  expect(await check(key("closed"))).toEqual([401, { ok: false, message: KEY_REFUSED }]);
  refused = true;
  expect(await check(key("not mine"))).toEqual([401, { ok: false, message: KEY_REFUSED }]);
  // Any other refusal gives its reason to the form too.
  const elsewhere = await check({ ...key("mine"), "sec-fetch-site": "cross-site" });
  expect(elsewhere).toEqual([
    403,
    { ok: false, message: "Queries run here from the pages of these docs only." },
  ]);
  expect(log.mock.calls).toEqual([]);
  // In the docs key it is their author's fault: Next.js gets the error, and tells it.
  process.env.CLIENT_ID = "docs\tid";
  expect(() => runClient(asked("192.0.2.31"))).toThrow("clientId");
  log.mockRestore();
});

test("a probe is told that Twitch refuses the docs key, the commit online, and nothing else", async () => {
  let at = Date.now();
  process.env.VERCEL_GIT_COMMIT_SHA = "60d5e30";
  /** Asked once what was told before is too old. */
  const next = () => {
    at += CHECKED_MS;
    return docsKeyTaken(at);
  };
  expect(await next()).toBe(true);
  const sent = network.mock.calls.length;
  await Promise.all(Array.from({ length: 50 }, () => docsKeyTaken(at + 1)));
  expect(network.mock.calls.length).toBe(sent);
  // IGDB refuses the query, or is down: the key is as good as before.
  status = 413;
  expect(await next()).toBe(true);
  [status, refused] = [401, true];
  expect(await next()).toBe(false);
  const said = await health();
  expect([said.status, await said.text()]).toEqual([503, '{"ok":false,"commit":"60d5e30"}']);
  // Asked again sooner than a good answer.
  [status, refused] = [200, false];
  expect(await docsKeyTaken(at + REFUSED_MS - 1)).toBe(false);
  at += REFUSED_MS;
  expect(await docsKeyTaken(at)).toBe(true);
  // Our probe looks for the text "ok":true, as it is here.
  const well = await health();
  expect([well.status, await well.text()]).toEqual([200, '{"ok":true,"commit":"60d5e30"}']);
  delete process.env.CLIENT_ID;
  delete process.env.TWITCH_CLIENT_ID;
  expect(await next()).toBe(false);
});

test("a probe is answered while IGDB is slow to", async () => {
  slow = 1000;
  const from = performance.now();
  expect(await docsKeyTaken(Date.now() + 100 * CHECKED_MS, 20)).toBe(true);
  expect(performance.now() - from).toBeLessThan(500);
});
