// A run that gives no answer says why, and what would give one.
import { afterEach, expect, test } from "bun:test";
import { ask, Failure } from "./relay";

const page = globalThis as { window?: unknown; sessionStorage?: unknown };
const fetched = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = fetched;
  delete page.window;
  delete page.sessionStorage;
});

/** What the page says when the docs server answers this, with the reader's own key or without. */
async function failure(answer: unknown, own = false) {
  if (own) {
    const kept = new Map([["igdb-kit-docs-key", JSON.stringify({ id: "a", secret: "b" })]]);
    page.window = { dispatchEvent: () => true };
    page.sessionStorage = {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => kept.set(k, v),
    };
  }
  globalThis.fetch = (async () => {
    if (answer instanceof Error) throw answer;
    return answer instanceof Response ? answer : Response.json(answer);
  }) as unknown as typeof fetch;
  const e = await ask("/api/query").catch((x) => x);
  return e instanceof Failure ? [e.message, e.offer] : e;
}
const refused = (status: number) => [{ title: "Refused", status, cause: "Why." }];
const error = (name: string) => ({
  data: null,
  sent: [],
  calls: [],
  ms: 1,
  error: { name, message: "Why." },
});

test("past the runs of the docs key, or without one, the page offers the reader's", async () => {
  expect(await failure(refused(429))).toEqual(["Why.", "key"]);
  expect(await failure(refused(503))).toEqual(["Why.", "key"]);
  expect(await failure(refused(429), true)).toEqual(["Why.", undefined]);
});

test("a key Twitch refuses is said, whose ever it is", async () => {
  expect(await failure(error("AuthError"))).toEqual([expect.stringContaining("docs key"), "key"]);
  expect(await failure(error("AuthError"), true)).toEqual([expect.stringContaining("your key"), "key"]);
});

test("a query that IGDB refuses is an answer, and says nothing of the key", async () => {
  const firewall = { name: "QueryError", message: "Why.", status: 403, query: true };
  for (const own of [false, true])
    expect(await failure({ ...error("QueryError"), error: firewall }, own)).toMatchObject({
      error: firewall,
    });
});

test("a query too heavy is offered lighter", async () => {
  expect(await failure(refused(504))).toEqual(["Why.", "lighter"]);
  expect(await failure(error("PayloadTooLargeError"))).toEqual([expect.stringContaining("10 MB"), "lighter"]);
});

test("a server that cannot be reached says so", async () => {
  expect(await failure(new Error("offline"))).toEqual([expect.stringContaining("connection"), undefined]);
  expect(await failure(null)).toEqual([expect.stringContaining("connection"), undefined]);
});

test("what the host answers in the docs server's place is said too", async () => {
  const error = { code: "FUNCTION_INVOCATION_TIMEOUT", message: "An error occurred." };
  const down = (status: number) => [expect.stringContaining(`status ${status}`), undefined];
  expect(await failure(Response.json({ error }, { status: 504 }))).toEqual(down(504));
  expect(await failure(new Response("<h1>Bad gateway</h1>", { status: 502 }))).toEqual(down(502));
  const crowded = Response.json({ error }, { status: 429 });
  expect(await failure(crowded)).toEqual([expect.stringContaining("Too many runs"), undefined]);
});
