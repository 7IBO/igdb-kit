// The errors of the docs' server on their way to the console: none holds a word that a visitor could
// have typed, none keeps an answer waiting, and a console that is down breaks nothing.
import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { NetworkError, QueryError } from "../../packages/igdb-kit/src/index.ts";
import { POST as runJob } from "../app/jobs/console/route";
import { onRequestError } from "../instrumentation";
import vercel from "../vercel.json";
import {
  inKnownWords,
  isAnswer,
  JOBS,
  MOST,
  PATIENCE_MS,
  report,
  reportOf,
  sendError,
} from "./console-errors";

const env = { ...process.env };
const CONTEXT = Symbol.for("@vercel/request-context");
const host = globalThis as unknown as Record<symbol, unknown>;
let network: ReturnType<typeof spyOn>;
let log: ReturnType<typeof spyOn>;
/** What the console answers. */
let answer: (signal?: AbortSignal | null) => Response | Promise<Response>;
/** What the host was asked to finish once the answer has left. */
let left: Promise<unknown>[];
/** The host's word that these docs are the ones online: one more each time, or the last one's exchange serves again. */
let token = 0;
const base64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const word = () =>
  `${base64({})}.${base64({ sub: `docs ${token++}`, exp: Date.now() / 1000 + 3600 })}.signed`;

beforeEach(() => {
  Object.assign(process.env, {
    VERCEL_ENV: "production",
    VERCEL_GIT_COMMIT_SHA: "441b4c3",
    NEXT_RUNTIME: "nodejs",
  });
  answer = () => new Response(null, { status: 202 });
  left = [];
  const headers = { "x-vercel-oidc-token": word() };
  host[CONTEXT] = { get: () => ({ headers, waitUntil: (p: Promise<unknown>) => left.push(p) }) };
  network = spyOn(globalThis, "fetch").mockImplementation((async (url: string, init?: RequestInit) =>
    url === "https://oidc.vercel.com/~token"
      ? Response.json({ token: "for the console", expiry: Date.now() / 1000 + 3600 })
      : answer(init?.signal)) as typeof fetch);
  log = spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  network.mockRestore();
  log.mockRestore();
  delete host[CONTEXT];
  for (const k of ["VERCEL_ENV", "VERCEL_GIT_COMMIT_SHA", "NEXT_RUNTIME"])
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
    ["Twitch refuses the docs key.", "Twitch refuses the docs key."],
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
  for (const copy of [undefined, "preview", "development"]) {
    if (copy) process.env.VERCEL_ENV = copy;
    else delete process.env.VERCEL_ENV;
    await sendError(new Error("x"), somewhere());
    await JOBS["console-ping"]?.();
  }
  expect([network.mock.calls.length, logged()]).toEqual([0, []]);
  process.env.VERCEL_ENV = "production";
  delete host[CONTEXT];
  await JOBS["console-ping"]?.();
  expect(network.mock.calls.length).toBe(0);
  expect(logged()).toEqual([
    expect.stringMatching(/^The console did not get the ping: .*x-vercel-oidc-token/),
  ]);
});

test("a console that hangs keeps no answer waiting, and is left after 2.5 seconds", async () => {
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

test(`an error leaves once a minute, and ${MOST} of them at most`, async () => {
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
  now.mockRestore();
});

test("an error caught here is told, and what IGDB or a run past its time gives is none", async () => {
  const past = AbortSignal.abort(new DOMException("too long", "TimeoutError")).reason;
  const answers = [new QueryError("bad field: ada"), new NetworkError("down"), past];
  expect([...answers, new TypeError("x"), undefined].map(isAnswer)).toEqual([true, true, true, false, false]);
  const where = somewhere();
  await report(new TypeError("Ada is not iterable"), where);
  expect((await got()).map(({ body }) => body.message)).toEqual(["… is not iterable"]);
  expect(logged()).toEqual([
    expect.stringMatching(/^POST \/api\/run\/\[demo\]\/\d+: TypeError: … is not iterable\n\s+at .*test\.ts/),
  ]);
  // Anything can be thrown.
  await report("Ada", somewhere());
  await report(undefined, somewhere());
  expect((await got()).slice(1).map(({ body }) => body.message)).toEqual(["…", "undefined"]);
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
  expect(Object.keys(vercel.schedules).sort()).toEqual(Object.keys(JOBS).sort());
  for (const { function: to, timezone } of Object.values(vercel.schedules))
    expect([to, timezone]).toEqual(["jobs/console", "UTC"]);
  const { experimentalTriggers } = vercel.functions["app/jobs/console/route.ts"];
  expect(experimentalTriggers).toEqual([{ type: "schedule/v1beta" }]);
});
