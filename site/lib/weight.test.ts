import { expect, test } from "bun:test";
import type { Schema } from "./links";
import type { QueryState } from "./query";
import { allEndpoints, fieldOf, fields } from "./schema";
import { fewer, HEAVY, lighter, weightOf } from "./weight";

const all = Object.fromEntries(allEndpoints.map((e) => [e, fields(e)])) as Schema;
const q = (endpoint: string, select: string[], limit = 10): QueryState => ({
  endpoint,
  select,
  where: [],
  sort: null,
  limit,
  offset: 0,
  returns: "list",
});

test("the estimate is of the size measured on IGDB on 23/12", () => {
  const near = (s: QueryState, kb: number) => {
    const n = weightOf(all, s) / 1024;
    expect([s.select, n > kb / 4 && n < kb * 4]).toEqual([s.select, true]);
  };
  // 500 games by number of ratings, whole: 2 MB.
  near(q("games", ["*"], 500), 2000);
  near(q("games", ["name"], 500), 20);
  expect(weightOf(all, q("companies", ["published.*"]))).toBeGreaterThan(HEAVY);
  expect(weightOf(all, { ...q("games", ["*"]), returns: "count" })).toBe(0);
});

test("the lighter query is light, and still one igdb-kit takes", () => {
  const s = q("game_engines", ["*", "companies.developed.*", "companies.name"]);
  const less = lighter(all, s) as string[];
  expect(less).toEqual(["*", "companies.developed.name", "companies.name"]);
  expect(weightOf(all, { ...s, select: less })).toBeLessThan(weightOf(all, s));
  for (const p of less) if (p !== "*") expect([p, Boolean(fieldOf(s.endpoint, p))]).toEqual([p, true]);
  expect(lighter(all, q("games", ["name"], 500))).toBeNull();
  expect(fewer(all, s)).toBeLessThan(10);
});
