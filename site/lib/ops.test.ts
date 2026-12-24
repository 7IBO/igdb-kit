// The builder's operators, held to igdb-kit's filters: a method the library
// adds to a filter, and the builder does not offer, fails here instead of
// going unnoticed (the builder once missed not in).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createIGDB } from "../../packages/igdb-kit/src/index.ts";
import { kitQuery } from "./kit-run";
import {
  dateBegun,
  dateText,
  dayOf,
  daySeconds,
  filled,
  isList,
  noValue,
  opApi,
  opFor,
  opsFor,
  secondsOf,
  startWith,
  valueError,
  valuesFor,
  valueText,
} from "./ops";
import type { FieldInfo, QueryState } from "./query";

const WHERE = readFileSync(path.join(import.meta.dir, "../../packages/igdb-kit/src/query/where.ts"), "utf8");

/** The methods of one of where.ts's filter interfaces, NullFilter's included. */
function methods(name: string): string[] {
  const body = (n: string) =>
    WHERE.match(new RegExp(`interface ${n}\\b[^{]*\\{([\\s\\S]*?)\\n\\}`))?.[1] ?? "";
  const own = (b: string) => [...b.matchAll(/^\s+(\w+)\(/gm)].map((m) => m[1] as string);
  return [...new Set([...own(body(name)), ...own(body("NullFilter"))])];
}

const field = (type: string, extra: Partial<FieldInfo> = {}) =>
  ({ name: "x", type, array: false, description: "", ...extra }) as FieldInfo;

// What the builder leaves out on purpose, and why.
const LEFT_OUT: Record<string, Record<string, string>> = {
  TimestampFilter: { in: "exact seconds help nobody choose a date", notIn: "the same" },
  ArrayFilter: { notAll: "deprecated: IGDB has no such operator, it throws" },
};

test.each([
  ["NumberFilter", field("integer")],
  ["NumberFilter", field("number")],
  ["TimestampFilter", field("timestamp")],
  ["StringFilter", field("string")],
  ["BooleanFilter", field("boolean")],
  ["ArrayFilter", field("integer", { array: true })],
])("the builder offers every method of %s", (filter, f) => {
  const offered = new Set<string>(opsFor(f));
  const missing = methods(filter).filter((m) => !offered.has(m) && !LEFT_OUT[filter]?.[m]);
  expect(missing).toEqual([]);
});

test("the builder offers nothing the filters lack", () => {
  const all = new Set(
    [
      "NumberFilter",
      "TimestampFilter",
      "StringFilter",
      "BooleanFilter",
      "ArrayFilter",
      "NamedFilter",
    ].flatMap(methods),
  );
  for (const t of ["integer", "number", "timestamp", "string", "boolean"])
    for (const op of opsFor(field(t))) expect(all.has(op)).toBe(true);
});

// Every operator the form offers on the fields IGDB takes in its own way:
// igdb-kit accepts it, and writes what the bubble says.
test.each([
  ["games", field("number", { name: "rating" }), ["80", "90"]],
  ["games", field("string", { name: "checksum" }), ["x", "y"]],
  ["characters", field("string", { name: "akas", array: true }), ["x", "y"]],
  ["popularity_primitives", field("number", { name: "value" }), ["1", "2"]],
])("on %s, %o: each operator is written as its bubble says", (endpoint, f, two) => {
  const igdb = createIGDB({ clientId: "x", clientSecret: "x" });
  for (const op of opsFor(f)) {
    const values = noValue(op) ? [] : isList(op) ? two : two.slice(0, 1);
    const s = { endpoint, select: [], where: [{ id: 1, field: f.name, op, values }], limit: 1, offset: 0 };
    const q = kitQuery(igdb, { ...s, sort: null, returns: "list" } as QueryState, () => f);
    const written = q.toApicalypse().match(/where (.*?);/)?.[1] as string;
    const said = opApi(op, f)
      .replace(/\ba\b/g, two[0] as string)
      .replace(/\bb\b/g, two[1] as string);
    const bare = (t: string) => t.replaceAll(`${f.name} `, "").replaceAll('"', "").replace(/\s/g, "");
    // One value: the bubble gives the sign alone.
    expect(bare(written)).toStartWith(bare(said));
  }
});

test("a second value asks for one of them, and a list keeps its operator", () => {
  expect(opFor("eq", ["8"])).toBe("eq");
  expect(opFor("eq", ["8", "9"])).toBe("in");
  expect(opFor("ne", ["8", "9"])).toBe("notIn");
  expect(opFor("all", ["8", "9"])).toBe("all");
  expect(opFor("between", ["8", "9"])).toBe("between");
});

test("what a condition shows as it starts is in the query", () => {
  for (const type of ["boolean", "string", "integer", "timestamp"])
    for (const op of opsFor(field(type))) {
      const values = startWith(field(type), op);
      // A yes or no shows "true" from the start; the others show an empty field.
      expect([type, op, values]).toEqual([type, op, type === "boolean" && !noValue(op) ? ["true"] : []]);
    }
  expect(filled({ op: "eq", values: startWith(field("boolean"), "eq") })).toBe(true);
});

test("another operator keeps the values it can take", () => {
  const companies = field("relation", { array: true, endpoint: "companies", named: true });
  expect(valuesFor(companies, "any", "none", ["1", "2"])).toEqual(["1", "2"]);
  expect(valuesFor(companies, "named", "any", ["Nintendo"])).toEqual([]);
  expect(valuesFor(companies, "any", "named", ["70"])).toEqual([]);
  expect(valuesFor(field("integer"), "in", "gte", ["1", "2"])).toEqual(["1"]);
  expect(valuesFor(field("integer"), "gte", "isNull", ["1"])).toEqual([]);
  expect(valuesFor(field("boolean"), "isNull", "eq", [])).toEqual(["true"]);
  // The second date alone is kept, in its place.
  expect(valuesFor(field("timestamp"), "between", "between", ["", "9"])).toEqual(["", "9"]);
  expect(valuesFor(field("timestamp"), "gte", "between", ["9"])).toEqual(["9"]);
});

test("a date is typed with digits alone, and every start of one is right", () => {
  let text = "";
  for (const digit of "2024013") {
    text = dateText(text + digit);
    expect([text, dateBegun(text)]).toEqual([text, true]);
  }
  expect(text).toBe("2024-01-3");
  // Whole, it is a day or it is wrong: nothing more to wait for.
  expect(dateBegun("2024-02-30")).toBe(false);
  // Deleted back to the year, its hyphen does not come back.
  expect(dateText("2024-")).toBe("2024-");
  expect(dateText("2024")).toBe("2024");
  for (const wrong of ["31/01/2024", "Jan 2024", "20245-", "2024-013"]) expect(dateBegun(wrong)).toBe(false);
});

test("a day is one of the calendar", () => {
  expect(daySeconds("2024-02-29")).toBe(1_709_164_800);
  expect(dayOf("1709164800")).toBe("2024-02-29");
  expect(dayOf(String(daySeconds("1962-04-01")))).toBe("1962-04-01");
  for (const wrong of ["2023-02-29", "2023-02-30", "2024-13-01", "2024-1-1", "", "2024"])
    expect([wrong, daySeconds(wrong)]).toEqual([wrong, null]);
  expect(secondsOf("2024-01-01T12:30:00Z")).toBe(1_704_112_200);
  expect(secondsOf("1704112200")).toBeNull();
});

test("a value read from an address is one its field can hold", () => {
  const [date, id] = [field("timestamp"), field("relation", { endpoint: "platforms" })];
  expect(valueError(date, "gte", "1709164800")).toBeNull();
  // Seconds no calendar has a day for: they stopped the page.
  for (const wrong of ["99999999999999", "-99999999999999", "2023-02-30", ""]) {
    expect(valueError(date, "gte", wrong)).toContain("is not a date");
    expect(dayOf(wrong)).toBe("");
  }
  expect(valueError(field("boolean"), "eq", "maybe")).toContain("neither true nor false");
  expect(valueError(id, "any", "PS5")).toContain("is not an id");
  expect(valueError(id, "named", "PS5")).toBeNull();
  expect(valueText(id, "eq", "007")).toBe("7");
  expect(valueText(field("integer"), "gte", "-0")).toBe("-0");
  expect(valueText(id, "named", "007")).toBe("007");
  expect(valueText(field("string"), "eq", " 007")).toBe(" 007");
});
