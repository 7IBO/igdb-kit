import { expect, test } from "bun:test";
import { cacheKey } from "../../packages/igdb-kit/src/cache.ts";
import { memoryCache } from "../../packages/igdb-kit/src/index.ts";
import { type Exchange, ExchangeMemo, replayingCache, trim } from "./exchanges";
import { checkState } from "./query";
import { fill, SAME_ROWS } from "./same-rows";
import { answered, kb, opensOn, requests } from "./summary";

const call = (cached: boolean) => ({ cached });

test("a run's requests are the ones that reached IGDB", () => {
  expect(requests([call(false)])).toBe("1 request");
  expect(requests([call(false), call(false)])).toBe("2 requests");
  expect(requests([call(true), call(false)])).toBe("1 request, 1 from cache");
  expect(requests([call(true), call(true)])).toBe("all 2 from cache");
  expect(requests([call(true)])).toBe("from cache");
  // A multiquery of six is one request.
  expect(requests([call(false)], 6)).toBe("6 queries in 1 request");
});

test("sizes read in B and kB", () => {
  expect([25, 2048, 1_729_536].map(kb)).toEqual(["25 B", "2.0 kB", "1689 kB"]);
});

const exchange = (data: unknown): Exchange => ({
  path: "games",
  body: "fields name;",
  status: 200,
  ms: 10,
  data,
  rows: Array.isArray(data) ? data.length : 1,
  total: null,
  cached: false,
  grouped: false,
});

test("a request's answer is said once: the total only when IGDB holds more", () => {
  const e = exchange([{ id: 1 }, { id: 2 }]);
  expect(answered({ ...e, total: 2 })).toEqual(["2 rows", "10 ms"]);
  expect(answered({ ...e, total: 1998 })).toEqual(["2 of 1,998 rows", "10 ms"]);
  expect(answered({ ...e, cached: true })).toEqual(["2 rows", "from cache"]);
  expect(answered({ ...e, grouped: true })).toEqual(["2 rows", "in the multiquery"]);
  expect(answered({ ...exchange({ count: 442 }), path: "games/count" })).toEqual(["count 442", "10 ms"]);
  expect(answered({ ...exchange(null), status: 403 })).toEqual(["403", "10 ms"]);
});

test("IGDB's view opens on the last request, or on the one IGDB refused when the run ended so", () => {
  const [row, refused] = [exchange([{ id: 1 }]), { ...exchange({ message: "Forbidden" }), status: 403 }];
  const forbidden = { status: 403, before: false };
  expect(opensOn([row, row])).toBe(1);
  // igdb-kit then asked for one row: the key works.
  expect(opensOn([refused, row], forbidden)).toBe(0);
  expect(opensOn([row, refused, refused, row], forbidden)).toBe(2);
  // The row itself got another failure.
  expect(opensOn([refused, { ...refused, status: 503 }], forbidden)).toBe(0);
  // A request that failed was sent again. No game has the name asked for: such an error holds no status.
  expect(opensOn([{ ...refused, status: 429 }, row], { before: false })).toBe(1);
  // igdb-kit refuses a text in place of a number itself, with no status: IGDB is then sent the same query.
  expect(opensOn([refused, row], { before: true })).toBe(0);
  expect(opensOn([row], { before: true })).toBe(0);
  expect(opensOn([])).toBe(-1);
});

const rows = (n: number) => Array.from({ length: n }, (_, id) => ({ id }));

test("igdb-kit's own rows travel once, whatever their number, and come back whole", () => {
  const kit = rows(500);
  const sent = trim([exchange(rows(120)), exchange(rows(500))], kit);
  expect(sent[1]?.data).toBe(SAME_ROWS);
  // Another long answer keeps its first rows, and says how many it had.
  expect(sent[0]?.data).toEqual(rows(50));
  expect(sent[0]?.rows).toBe(120);
  expect(fill(sent, kit)[1]?.data).toEqual(kit);
  expect(fill(trim([exchange(kit)], { data: kit, total: 500 }), { data: kit })[0]?.data).toEqual(kit);
});

test("an answer from the cache is replayed with its data", async () => {
  const memo = new ExchangeMemo();
  const out: Exchange[] = [];
  const store = memoryCache();
  await memo.put(exchange(rows(2)));
  const key = await cacheKey("games", "fields name;");
  await store.set(key, JSON.stringify({ data: rows(2), count: null }), 60_000);
  await replayingCache(store, memo, out).get(key);
  expect(out).toEqual([{ ...exchange(rows(2)), ms: 0, cached: true }]);
});

test("only a query the builder writes is read", () => {
  const ok = {
    endpoint: "games",
    select: ["name"],
    where: [],
    sort: null,
    limit: 10,
    offset: 0,
    returns: "list",
  };
  expect(checkState(ok)).toEqual(ok as never);
  for (const bad of [
    null,
    "x",
    { ...ok, select: "name" },
    { ...ok, limit: -1 },
    { ...ok, returns: "all" },
    { ...ok, returns: ["list"] },
    { ...ok, where: [{ field: "name", op: "drop", values: [] }] },
    { ...ok, where: [{ field: "name", op: ["eq"], values: [] }] },
    { ...ok, where: [{ field: "name", op: { toString: 1 }, values: [] }] },
    { ...ok, where: [{ field: "name", op: "eq", values: [{}] }] },
  ])
    expect(checkState(bad)).toBeNull();
  // An address written by hand holds the number as a number.
  const byHand = { ...ok, where: [{ field: "rating", op: "gte", values: [80] }] };
  expect(checkState(byHand)?.where[0]?.values).toEqual(["80"]);
});
