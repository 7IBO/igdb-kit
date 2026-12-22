// The builder's operators, held to igdb-kit's filters: a method the library
// adds to a filter, and the builder does not offer, fails here instead of
// going unnoticed (the builder once missed not in).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { type FieldInfo, opsFor } from "./query";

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
