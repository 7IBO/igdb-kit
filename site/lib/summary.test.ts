import { expect, test } from "bun:test";
import { cacheKey } from "../../packages/igdb-kit/src/cache.ts";
import { memoryCache } from "../../packages/igdb-kit/src/index.ts";
import { type Exchange, ExchangeMemo, replayingCache, trim } from "./exchanges";
import { checkState } from "./query";
import { fill, SAME_ROWS } from "./same-rows";
import { kb, requests } from "./summary";

const call = (cached: boolean) => ({ cached });

test("a run's requests are the ones that reached IGDB", () => {
  expect(requests([call(false)])).toBe("1 request");
  expect(requests([call(false), call(false)])).toBe("2 requests");
  expect(requests([call(true), call(false)])).toBe("1 request, 1 answer from cache");
  expect(requests([call(true), call(true)])).toBe("0 requests, from cache");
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
    { ...ok, where: [{ field: "name", op: "drop", values: [] }] },
    { ...ok, where: [{ field: "name", op: "eq", values: [1] }] },
  ])
    expect(checkState(bad)).toBeNull();
});
