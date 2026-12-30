// The errors of the docs' server on their way to the console: none holds a word that a visitor could
// have typed, none keeps an answer waiting, and a console that is down breaks nothing.
import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import {
  AuthError,
  IGDBError,
  NetworkError,
  NotFoundError,
  PayloadTooLargeError,
  QueryError,
  QueryTimeoutError,
  QueueFullError,
  RateLimitError,
  TierError,
} from "../../packages/igdb-kit/src/index.ts";
import { POST as checkKey } from "../app/api/key/route";
import { GET as readNames } from "../app/api/names/route";
import { POST as runJob } from "../app/jobs/console/route";
import { onRequestError } from "../instrumentation";
import vercel from "../vercel.json";
import { inKnownWords, isOurs, JOBS, MOST, PATIENCE_MS, report, reportOf, sendError } from "./console-errors";

const env = { ...process.env };
/** What the docs online run with. */
const ONLINE = {
  VERCEL_ENV: "production",
  VERCEL_PROJECT_PRODUCTION_URL: "igdb-kit.7ibo.dev",
  VERCEL_GIT_COMMIT_SHA: "441b4c3",
  NEXT_RUNTIME: "nodejs",
  CLIENT_ID: "docs id",
  CLIENT_SECRET: "docs secret",
};
const CONTEXT = Symbol.for("@vercel/request-context");
const host = globalThis as unknown as Record<symbol, unknown>;
let network: ReturnType<typeof spyOn>;
let log: ReturnType<typeof spyOn>;
/** What the console answers. */
let answer: (signal?: AbortSignal | null) => Response | Promise<Response>;
/** What IGDB answers to a query. */
let igdb: (query: string) => Response;
/** What the host was asked to finish once the answer has left. */
let left: Promise<unknown>[];
/** The host's word that these docs are the ones online: new each time, or the last exchange serves again. */
let token = 0;
const base64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const word = () =>
  `${base64({})}.${base64({ sub: `docs ${token++}`, exp: Date.now() / 1000 + 3600 })}.signed`;

beforeEach(() => {
  Object.assign(process.env, ONLINE);
  answer = () => new Response(null, { status: 202 });
  igdb = () => Response.json([]);
  left = [];
  const headers = { "x-vercel-oidc-token": word() };
  host[CONTEXT] = { get: () => ({ headers, waitUntil: (p: Promise<unknown>) => left.push(p) }) };
  network = spyOn(globalThis, "fetch").mockImplementation((async (url: string, init?: RequestInit) => {
    const { host: to } = new URL(url);
    if (to === "oidc.vercel.com")
      return Response.json({ token: "for the console", expiry: Date.now() / 1000 + 3600 });
    if (to === "id.twitch.tv") return Response.json({ access_token: "token", expires_in: 5_000_000 });
    return to === "api.igdb.com" ? igdb(`${init?.body}`) : answer(init?.signal);
  }) as typeof fetch);
  log = spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  network.mockRestore();
  log.mockRestore();
  delete host[CONTEXT];
  for (const k of Object.keys(ONLINE))
    if (env[k] === undefined) delete process.env[k];
    else process.env[k] = env[k];
});

type Sent = { path: string; init: RequestInit; body: Record<string, string> };
/** What the console got, once every send has ended. */
async function got(): Promise<Sent[]> {
  await Promise.all(left);
  const calls = network.mock.calls as [url: string, init: RequestInit][];
  return calls
    .map(([url, init]) => ({ url: new URL(url), init }))
    .filter(({ url }) => url.host === "console.7ibo.dev")
    .map(({ url, init }) => ({
      path: url.pathname,
      init,
      body: init.body ? JSON.parse(`${init.body}`) : {},
    }));
}
/** A text that depends on the engine which runs these tests. */
const any = expect.any(String);
/** What the host's log holds. */
const logged = () => log.mock.calls.map(([line]: unknown[]) => String(line));
/** A place of its own for each test: the errors of the last minute are remembered between them. */
let place = 0;
const somewhere = () => ({ route: `/api/run/[demo]/${place++}`, method: "POST" });

test("a message keeps the words of an engine, and loses every other", () => {
  const reads: [string, string][] = [
    [
      "Cannot read properties of undefined (reading 'name')",
      "Cannot read properties of undefined (reading …)",
    ],
    ["rows.map is not a function", "… is not a function"],
    ["Unexpected token 'M', \"Mario kart\" is not valid JSON", "Unexpected token … is not valid JSON"],
    ["Maximum call stack size exceeded", "Maximum call stack size exceeded"],
    ["igdb-kit has no between() on games.rating", "igdb-kit has no between() on …"],
    ["ENOENT: no such file or directory, open '/var/task/x'", "ENOENT: no such file or directory, open …"],
    // Whether Twitch refused the docs key, or IGDB did.
    [
      "Twitch refused the key (403, invalid client secret). Compare it with your application's, where",
      "Twitch refused the key (403, invalid client … it with …",
    ],
    ["Authentication failed on games: Authorization Failure", "Authentication failed on …"],
    ["Forbidden on games/count: Forbidden", "Forbidden on …: Forbidden"],
    ["", ""],
  ];
  for (const [message, kept] of reads) expect(inKnownWords(message)).toBe(kept);
});

test("nothing that a visitor typed, no key and no address leaves", () => {
  const typed = ["ada@example.com", "Ada", "Lovelace", "0612345678", "tomb", "raider", "192.0.2.7"];
  const secrets = ["kd93hf82hf83hd83hf83", "ey.J0eXAi.OiJKV1Q", "s3cret"];
  const e = new TypeError(
    `Invalid value: "Ada Lovelace <ada@example.com>" (0612345678) from 192.0.2.7 in search "tomb raider"; ` +
      `Bearer ey.J0eXAi.OiJKV1Q; client kd93hf82hf83hd83hf83; redis://docs:s3cret@db.example.com:6379/0 ` +
      `at https://igdb-kit.7ibo.dev/api/names?like=tomb+raider`,
  );
  const sent = reportOf(e, somewhere());
  for (const text of [...typed, ...secrets, "example", "redis", "https", "like"])
    expect([text, JSON.stringify(sent).includes(text)]).toEqual([text, false]);
  expect(sent.message).toBe("Invalid value: …) from … in …; client … at …");
  // Nor what an error carries beside its message.
  const carried = { cause: e, digest: "Ada", errors: [e], query: "tomb raider", details: [{ title: "Ada" }] };
  const whole = reportOf(Object.assign(new QueryError("Ada"), carried), {
    ...somewhere(),
    path: "/api/run/a",
  });
  expect(Object.keys(whole)).toEqual([
    "source",
    "name",
    "message",
    "stack",
    "route",
    "path",
    "method",
    "version",
    "environment",
    "at",
  ]);
  expect([whole.name, whole.message]).toEqual(["QueryError", "…"]);
  expect(reportOf(Object.assign(new Error("x"), { name: "Ada Lovelace" }), somewhere()).name).toBe("Error");
  // Cut before it is read: what a cut leaves of a word is one more that nobody knows.
  const long = reportOf(new Error(`${"token ".repeat(166)}kd93hf82`), somewhere()).message;
  expect([long.length, long.endsWith("token …")]).toEqual([997, true]);
});

test("a stack keeps the lines that name a file, and none that the message wrote", () => {
  const e = new Error("typed\n    at ada (/home/ada/notes.ts:1:1)\n    at /home/ada:2:2");
  e.stack = [
    `Error: ${e.message}`,
    "    at async POST (/var/task/site/.next/server/chunks/[root-of-the-server]__1f1._.js:1:2345)",
    "    at async /var/task/site/.next/server/chunks/site_lib_1f1._.js:4:5",
    "    at new Foo (node:internal/process/task_queues:105:5)",
    "    at Array.map (<anonymous>)",
    "    at async Promise.all (index 0)",
    "    at eval (eval at x (/var/task/a.js:1:1), <anonymous>:1:1)",
  ].join("\n");
  const kept = reportOf(e, somewhere()).stack.split("\n");
  expect(kept).toEqual(e.stack.split("\n").slice(3, 7));
  e.stack = `Error: ${e.message}\n${"    at f (/var/task/a.js:1:1)\n".repeat(500)}`;
  expect(reportOf(e, somewhere()).stack.split("\n")).toHaveLength(30);
  e.stack = `Error: ${e.message}\n${`    at f (/var/task/${"a".repeat(400)}.js:1:1)\n`.repeat(30)}`;
  expect(reportOf(e, somewhere()).stack).toHaveLength(8_000);
  // Once the message has changed, nothing tells its lines from those of the stack.
  for (const now of ["x", "", "type", "at ada", e.message.slice(1)]) {
    e.message = now;
    expect([now, reportOf(e, somewhere()).stack]).toEqual([now, ""]);
  }
  expect(reportOf(new Error(), somewhere()).stack).toMatch(/^\s+at .*console-errors\.test\.ts:\d+:\d+/);
});

test("an error that nothing caught leaves with the pattern of its address, never the address", async () => {
  const request = { path: "/api/names?like=tomb+raider", method: "GET", headers: { cookie: "a=1" } };
  const context = { routerKind: "App Router", routePath: "/api/names", routeType: "route" } as const;
  await onRequestError(new TypeError("x is not a function"), request, context as never);
  const [sent, ...more] = await got();
  expect([sent?.path, more.length, sent?.init.method]).toEqual(["/api/ingest/errors", 0, "POST"]);
  expect(new Headers(sent?.init.headers).get("authorization")).toBe("Bearer for the console");
  const { stack, at, ...said } = sent?.body ?? {};
  expect(said).toEqual({
    source: "server",
    name: "TypeError",
    message: "… is not a function",
    route: "/api/names",
    method: "GET",
    version: "441b4c3",
    environment: "production",
  });
  expect(stack).toMatch(/^\s+at .*console-errors\.test\.ts:\d+:\d+/);
  expect(Date.now() - Date.parse(at ?? "")).toBeLessThan(5_000);
  // The host's word goes to Vercel alone, for one that only the console takes.
  const [[, exchange]] = network.mock.calls as [string, RequestInit][];
  expect(JSON.parse(`${exchange?.body}`)).toMatchObject({ aud: "https://console.7ibo.dev" });
});

test("nothing leaves a copy of the docs, nor docs without the host's word", async () => {
  const copies = [
    { VERCEL_ENV: "" },
    { VERCEL_ENV: "preview" },
    { VERCEL_ENV: "development" },
    // The docs that someone else puts online from this repository.
    { VERCEL_PROJECT_PRODUCTION_URL: "docs-of-ada.vercel.app" },
  ];
  for (const copy of copies) {
    Object.assign(process.env, ONLINE, copy);
    await sendError(new Error("x"), somewhere());
    expect(await JOBS["console-ping"]?.()).toBe(false);
  }
  expect(network.mock.calls.length).toBe(0);
  expect(logged()).toEqual(
    copies.map(() => "No ping: these docs are not the ones at https://igdb-kit.7ibo.dev"),
  );
  log.mockClear();
  Object.assign(process.env, ONLINE);
  delete host[CONTEXT];
  expect(await JOBS["console-ping"]?.()).toBe(false);
  expect(network.mock.calls.length).toBe(0);
  expect(logged()).toEqual([
    expect.stringMatching(/^The console did not get the ping: .*x-vercel-oidc-token/),
  ]);
});

test("a console that hangs keeps no answer waiting, and is left after 2.5 seconds", async () => {
  expect(PATIENCE_MS).toBe(2_500);
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  const patience = spyOn(AbortSignal, "timeout").mockImplementation(() => timeout(30));
  answer = (signal) => new Promise((_, no) => signal?.addEventListener("abort", () => no(signal.reason)));
  await sendError(new Error("x"), somewhere());
  const ended = await Promise.race([left[0]?.then(() => true), Bun.sleep(1).then(() => false)]);
  expect([left.length, ended]).toEqual([1, false]);
  expect(await got()).toHaveLength(1);
  expect(patience.mock.calls).toEqual([[PATIENCE_MS]]);
  expect(logged()).toEqual(["The console did not get the error: The operation timed out."]);
  patience.mockRestore();
});

test("a refusal of the console throws nothing, is not tried again, and its line holds no token", async () => {
  answer = () => Response.json({ error: "for the console" }, { status: 401 });
  await sendError(new Error("x"), somewhere());
  expect(await got()).toHaveLength(1);
  expect(logged()).toEqual(["The console refused the error: 401"]);
});

test("an error leaves once a minute, and ten of them at most", async () => {
  expect(MOST).toBe(10);
  const from = Date.now() + 120_000;
  const now = spyOn(Date, "now").mockReturnValue(from);
  const one = somewhere();
  for (const typed of ["Ada", "Grace"]) await sendError(new Error(`${typed} is not defined`), one);
  expect(await got()).toHaveLength(1);
  for (let i = 0; i < 20; i++) await sendError(new Error("x"), somewhere());
  expect(await got()).toHaveLength(MOST);
  now.mockReturnValue(from + 60_000);
  await sendError(new Error("Ada is not defined"), one);
  expect(await got()).toHaveLength(MOST + 1);
  // Two examples that break in the same words are two errors.
  now.mockReturnValue(from + 180_000);
  for (const path of ["/api/run/first", "/api/run/count"]) await sendError(new Error("x"), { ...one, path });
  expect((await got()).slice(MOST + 1).map(({ body }) => body.path)).toEqual([
    "/api/run/first",
    "/api/run/count",
  ]);
  now.mockRestore();
});

test("the docs' author is told of what is theirs to repair, and of nothing else", () => {
  /**
   * A visitor's query on the docs key, then one that the docs wrote, on the docs key and on the visitor's,
   * and one that they wrote around a text of the visitor's.
   */
  const runs = [
    { ours: false, ownKey: false },
    { ours: true, ownKey: false },
    { ours: true, ownKey: true },
    { ours: true, typed: true, ownKey: false },
  ];
  /** A 403, with the words of igdb-kit: they alone say whether it comes from Twitch or from IGDB. */
  const forbidden = (message: string) => new AuthError(message, { status: 403, endpoint: "companies" });
  const past = (name: string) => AbortSignal.abort(new DOMException("too long", name)).reason;
  const table: [unknown[], told: boolean[]][] = [
    [
      [new TypeError("fetch failed"), new Error("x"), "Ada", undefined, null],
      [true, true, true, true],
    ],
    [
      [new AuthError("x"), forbidden("Twitch refused the key (403, invalid client secret).")],
      [true, true, false, true],
    ],
    // On a visitor's key, this one can also be that key closed.
    [[forbidden("Forbidden on companies: Forbidden")], [false, true, false, false]],
    [
      [new QueryError("x"), new NotFoundError("x"), new PayloadTooLargeError("x"), new TierError("x")],
      [false, true, true, true],
    ],
    [
      [new NetworkError("x"), new RateLimitError("x"), new QueryTimeoutError("x"), new QueueFullError("x")],
      [false, false, false, false],
    ],
    [
      [new IGDBError("a page of HTML"), past("TimeoutError"), past("AbortError")],
      [false, false, false, false],
    ],
  ];
  for (const [thrown, told] of table)
    for (const e of thrown) expect([e, ...runs.map((run) => isOurs(e, run))]).toEqual([e, ...told]);
});

test("an error caught here is told, and written in the host's log in the same words", async () => {
  const run = { ours: false, ownKey: false };
  await report(new QueryError("Ada"), somewhere(), run);
  expect([await got(), logged()]).toEqual([[], []]);
  await report(new TypeError("Ada is not iterable"), somewhere(), run);
  expect((await got()).map(({ body }) => body.message)).toEqual(["… is not iterable"]);
  expect(logged()).toEqual([
    expect.stringMatching(/^POST \/api\/run\/\[demo\]\/\d+: TypeError: … is not iterable\n\s+at .*test\.ts/),
  ]);
  // Anything can be thrown.
  await report("Ada", somewhere(), run);
  await report(undefined, somewhere(), run);
  expect((await got()).slice(1).map(({ body }) => body.message)).toEqual(["…", "undefined"]);
});

test("what cannot be read, and a host that takes no more, cost nobody an answer", async () => {
  const run = { ours: false, ownKey: false };
  const unread = [Object.create(null), { message: 5 }, { stack: null }].map((o, i) =>
    i ? Object.assign(new Error("x"), o) : o,
  );
  for (const e of unread) await report(e, somewhere(), run);
  expect(await got()).toEqual([]);
  host[CONTEXT] = {
    get: () => ({
      headers: {},
      waitUntil: () => {
        throw new Error("too late");
      },
    }),
  };
  await sendError(new Error("x"), somewhere());
  expect(logged()).toHaveLength(4);
  for (const line of logged()) expect(line).toStartWith("The console did not get the error: ");
});

test("the report of a name looked up and of a key checked holds neither", async () => {
  const typed = { "x-forwarded-for": "192.0.2.9" };
  const own = { ...typed, "x-igdb-client-id": "lovelace", "x-igdb-client-secret": "a secret" };
  // A row that IGDB has never given, which the docs cannot read, then a query of the docs that it refuses.
  igdb = (query) =>
    Response.json([...query.matchAll(/query \w+ "(\w+)"/g)].map(([, name]) => ({ name, result: [null] })));
  const url = "https://docs.test/api/names?endpoint=companies&like=tomb+raider";
  expect((await readNames(new Request(url, { headers: typed }))).status).toBe(502);
  // IGDB's firewall takes such a text for an attack: nobody has anything to repair.
  igdb = () => Response.json({ message: "Forbidden" }, { status: 403 });
  const svg = new Request(`${url}+%3Csvg%3E`, { headers: typed });
  expect((await readNames(svg)).status).toBe(502);
  igdb = () => Response.json([{ title: "Lovelace", cause: "tomb raider" }], { status: 400 });
  const check = new Request("https://docs.test/api/key", { method: "POST", headers: own });
  expect((await checkKey(check)).status).toBe(502);
  const sent = (await got()).map(({ body }) => body);
  const same = { source: "server", version: "441b4c3", environment: "production", at: expect.any(String) };
  expect(sent).toEqual([
    { ...same, name: "TypeError", route: "/api/names", method: "GET", message: any, stack: any },
    { ...same, name: "QueryError", route: "/api/key", method: "POST", message: any, stack: any },
  ]);
  for (const text of ["tomb", "raider", "192.0.2.9", "lovelace", "secret"])
    expect([text, JSON.stringify([sent, logged()]).toLowerCase().includes(text)]).toEqual([text, false]);
});

/** A call of the function of the jobs, as Vercel's scheduler makes it. */
const due = (name: string, type = "com.vercel.schedule.v1beta") =>
  runJob(
    new Request("https://docs.test/", {
      method: "POST",
      headers: { "ce-type": type, "ce-vssschedulename": name },
    }),
  );

test("the ping holds nothing, and the test error is one that the console can read whole", async () => {
  expect((await due("console-ping")).status).toBe(204);
  const [ping] = await got();
  expect([ping?.path, ping?.init.body]).toEqual(["/api/ingest/ping", undefined]);
  // A ping that the console refuses is a run that the host shows as failed.
  answer = () => new Response(null, { status: 401 });
  expect((await due("console-ping")).status).toBe(502);
  expect(logged()).toEqual(["The console refused the ping: 401"]);
  const thrown = await due("console-test").then(
    () => undefined,
    (e: Error) => e,
  );
  expect(reportOf(thrown, somewhere())).toMatchObject({ name: "TestError", message: thrown?.message });
});

test("only a schedule of vercel.json starts a job, and its function has no address", async () => {
  for (const no of [due("console-ping", "com.example.order"), due("toString"), due("")])
    expect((await no).status).toBe(400);
  expect(await got()).toEqual([]);
  // The scheduler alone can call it online: a call that says nothing known is one to look at.
  expect(logged()).toEqual([
    '/jobs/console: no job for ["com.example.order","console-ping"]',
    '/jobs/console: no job for ["com.vercel.schedule.v1beta","toString"]',
    '/jobs/console: no job for ["com.vercel.schedule.v1beta",""]',
  ]);
  expect(Object.keys(vercel.schedules).sort()).toEqual(Object.keys(JOBS).sort());
  for (const { function: to, timezone } of Object.values(vercel.schedules))
    expect([to, timezone]).toEqual(["jobs/console", "UTC"]);
  // The host keeps the function up past the end of the send.
  const job = { maxDuration: 20, experimentalTriggers: [{ type: "schedule/v1beta" }] };
  expect(vercel.functions).toEqual({ "app/api/**/*": { maxDuration: 20 }, "app/jobs/console/route.ts": job });
  // The console waits 26 hours for a ping, and a day that no month has would never come.
  expect(vercel.schedules["console-ping"].schedule).toMatch(/^\d{1,2} \d{1,2} \* \* \*$/);
  const [, day, month] =
    /^\d{1,2} \d{1,2} (\d{1,2}) (\d{1,2}) \*$/.exec(vercel.schedules["console-test"].schedule) ?? [];
  expect(new Date(Date.UTC(2027, Number(month) - 1, Number(day))).getUTCDate()).toBe(Number(day));
});
