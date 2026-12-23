// The query the code tabs show is written by the site (lib/query), the one
// Try it sends by igdb-kit: every field of every table, with every operator
// the builder offers for it, must give the same text.
import { expect, test } from "bun:test";
import { createIGDB } from "../../packages/igdb-kit/src/index.ts";
import { kitQuery } from "./kit-run";
import { apicalypse, type FieldInfo, noValue, type Op, opsFor, type QueryState } from "./query";
import { allEndpoints, fields } from "./schema";

const igdb = createIGDB({ clientId: "test", clientSecret: "test" });
const returns = ["list", "first", "count", "total"] as const;
const ONE: Op[] = ["eq", "ne", "gt", "gte", "lt", "lte", "contains", "startsWith", "endsWith"];

function values(f: FieldInfo, op: Op) {
  if (noValue(op)) return [];
  const two =
    op === "named"
      ? ["Zelda", "Mario"]
      : f.endpoint
        ? ["1", "2"]
        : f.type === "string"
          ? ['Hades "x"', "Celeste"]
          : f.type === "boolean"
            ? ["true"]
            : f.type === "timestamp"
              ? ["1483228800", "1514764800"]
              : ["3", "5"];
  return ONE.includes(op) ? two.slice(0, 1) : two;
}

test("every field and operator gives igdb-kit's own Apicalypse", () => {
  let n = 0;
  const wrong: string[] = [];
  for (const endpoint of allEndpoints) {
    const list = fields(endpoint);
    const field = (name: string) => list.find((f) => f.name === name);
    for (const f of list.filter((x) => !x.deprecated))
      for (const op of opsFor(f)) {
        const s: QueryState = {
          endpoint,
          select: [f.name],
          where: [{ id: 1, field: f.name, op, values: values(f, op) }],
          sort: f.array || f.endpoint ? null : { field: f.name, dir: "asc" },
          limit: 10,
          offset: 5,
          returns: returns[n++ % returns.length] ?? "list",
        };
        const kit = kitQuery(igdb, s, field).toRequest().body.replace(/; /g, ";\n");
        if (apicalypse(s, field) !== kit) wrong.push(`${endpoint}.${f.name} ${op}: ${kit}`);
      }
  }
  expect(wrong).toEqual([]);
  // A schema read empty would pass without a single query.
  expect(n).toBeGreaterThan(5000);
});
