// What the foot of an answer says, and the notes under one that lacks something.
import { expect, test } from "bun:test";
import { absent, emptyReason, gapsOf, type Result, rowsSummary } from "./answer";
import type { FieldInfo, QueryState } from "./query";

const query = (more: Partial<QueryState> = {}): QueryState => ({
  endpoint: "games",
  select: ["name", "rating"],
  where: [],
  sort: null,
  limit: 10,
  offset: 0,
  returns: "list",
  ...more,
});
const answer = (more: Partial<Result>): Result => ({
  data: [],
  trace: [],
  count: 0,
  total: null,
  sent: [],
  ...more,
});
const field = (name: string) => ({ name, type: "string", array: false, description: "" }) as FieldInfo;

test("the foot says where the rows stand, and of how many", () => {
  const ten = answer({ count: 10, total: 1200 });
  expect(rowsSummary(query(), ten)).toBe("1–10 of 1,200");
  expect(rowsSummary(query({ offset: 20 }), ten)).toBe("21–30 of 1,200");
  expect(rowsSummary(query(), answer({ count: 10 }))).toBe("1–10");
  expect(rowsSummary(query(), answer({}))).toBe("0 rows");
  expect(rowsSummary(query({ returns: "first" }), answer({ count: 1 }))).toBe("1 row");
  expect(rowsSummary(query({ returns: "count" }), answer({ total: 1 }))).toBe("1 match");
});

test("an empty answer says why: past the end is not without a match", () => {
  expect(emptyReason(query({ offset: 50 }), 40, field)).toContain("Past the last row: 40 match");
  expect(emptyReason(query({ limit: 0 }), 40, field)).toBe("limit is 0. 40 match.");
  expect(emptyReason(query({ endpoint: "game_modes" }), 0, field)).toStartWith("No game modes match");
  const typo = query({ search: "zeld" });
  expect(emptyReason(typo, 0, field)).toBe(
    "No games match “zeld”. IGDB looks for whole words, all of them: check the spelling.",
  );
  const where = [{ id: 1, field: "rating", op: "gte" as const, values: ["90"] }];
  expect(emptyReason({ ...typo, where }, 0, field)).toEndWith("check the spelling, or loosen a condition.");
});

test("the fields IGDB left out are counted by row, whatever holds the rows", () => {
  const rows = [{ id: 1, name: "a", rating: 80 }, { id: 2, name: "b" }, { id: 3 }];
  const gaps = { of: ["name", "rating"], rows: 2 };
  expect(gapsOf(rows)).toEqual(gaps);
  expect(gapsOf({ data: rows, total: 3 })).toEqual(gaps);
  expect(gapsOf(rows.slice(0, 1))).toBeNull();
  expect(gapsOf(rows[0])).toBeNull();
  expect(gapsOf([{ id: 1 }, { id: 2 }])).toBeNull();
  for (const other of [null, 12, []]) expect(gapsOf(other)).toBeNull();
});

test("a field asked for and in no row is named, by its first part", () => {
  const q = query({ select: ["*", "id", "name", "franchise.name", "franchise.slug"] });
  const names = (data: unknown) => absent(q, data, field).map((f) => f.name);
  expect(names([{ id: 1, name: "a" }, { id: 2 }])).toEqual(["franchise"]);
  expect(names({ data: [{ id: 1 }], total: 1 })).toEqual(["name", "franchise"]);
  expect(names({ id: 1, name: "a" })).toEqual(["franchise"]);
  for (const other of [null, 12, []]) expect(names(other)).toEqual([]);
});
