// The values of a condition: what is typed or read from the address, and
// what the code and the query do with it.
import { describe, expect, test } from "bun:test";
import { apicalypse, kitCode } from "./code";
import { joinList, splitList, valueError } from "./ops";
import type { FieldInfo, QueryState } from "./query";
import { fields } from "./schema";

const list = fields("games");
const field = (n: string) => list.find((f) => f.name === n);
const code = (s: Partial<QueryState>) =>
  kitCode(
    { endpoint: "games", select: [], where: [], sort: null, limit: 10, offset: 0, returns: "list", ...s },
    field,
    () => null,
  );
const secs = (d: string) => String(Date.parse(`${d}T00:00:00Z`) / 1000);

describe("a list typed with commas", () => {
  test.each([
    ["Metroid, Star Wars", ["Metroid", "Star Wars"]],
    ['"Nintendo Co., Ltd.", Sega', ["Nintendo Co., Ltd.", "Sega"]],
    ["1,2 , 3,", ["1", "2", "3"]],
    ["", []],
    [" , ,", []],
  ])("%s", (text, values) => expect(splitList(text)).toEqual(values));
  test("is written back as it was typed", () => {
    const values = ["Nintendo Co., Ltd.", "Sega"];
    expect(splitList(joinList(values))).toEqual(values);
  });
});

describe("a value that does not fit", () => {
  const says = (name: string, v: string) => valueError(field(name) as FieldInfo, "gte", v);
  test("a decimal, which IGDB refuses in every filter", () => {
    expect(says("rating", "89.5")).toContain("whole number");
    expect(says("rating", "89")).toBeNull();
  });
  test("a word for a number, an id or a date", () => {
    expect(says("rating", "abc")).toContain("not a number");
    expect(says("platforms", "PS5")).toContain("numeric ids of platforms");
    expect(says("first_release_date", "soon")).toContain("year-month-day");
  });
  test("a date before 1970 and any text fit", () => {
    expect(says("first_release_date", secs("1958-10-18"))).toBeNull();
    expect(says("name", "89.5")).toBeNull();
  });
});

test("a date before 1970 is written as a day, which igdb-kit takes", () => {
  const where = [{ id: 1, field: "first_release_date", op: "lt" as const, values: [secs("1965-01-01")] }];
  expect(code({ where })).toContain('g.first_release_date.lt("1965-01-01")');
});

test("a condition still being filled in stays out of the query", () => {
  const where = [
    { id: 1, field: "first_release_date", op: "between" as const, values: [secs("2015-05-19"), ""] },
    { id: 2, field: "name", op: "contains" as const, values: [""] },
    { id: 3, field: "platforms", op: "any" as const, values: [] },
  ];
  expect(code({ where })).not.toContain("where");
  const s: QueryState = {
    endpoint: "games",
    select: [],
    where,
    sort: null,
    limit: 10,
    offset: 0,
    returns: "list",
  };
  expect(apicalypse(s, field)).toBe("limit 10;");
});

test("first() keeps the offset", () => {
  expect(code({ returns: "first", offset: 5 })).toContain(".offset(5)\n  .first()");
});
