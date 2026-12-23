// The builder's operators, held to igdb-kit's filters: a method the library
// adds to a filter, and the builder does not offer, fails here instead of
// going unnoticed (the builder once missed not in).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createIGDB } from "../../packages/igdb-kit/src/index.ts";
import { kitQuery } from "./kit-run";
import { isList, noValue, opApi, opFor, opsFor } from "./ops";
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
