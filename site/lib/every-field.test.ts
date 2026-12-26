// The query the code tabs show is written by the site (lib/query), the one
// Try it sends by igdb-kit: every field of every table, with every operator
// the builder offers for it, must give the same text.
import { expect, test } from "bun:test";
import { createIGDB } from "../../packages/igdb-kit/src/index.ts";
import { apicalypse, readable } from "./code";
import { kitQuery } from "./kit-run";
import { KIT_FILTERS, noValue, opsFor } from "./ops";
import type { FieldInfo, Op, QueryState } from "./query";
import { allEndpoints, fieldOf, fields, searchable } from "./schema";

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
        const kit = readable(kitQuery(igdb, s, field).toRequest().body);
        if (apicalypse(s, field) !== kit) wrong.push(`${endpoint}.${f.name} ${op}: ${kit}`);
      }
  }
  expect(wrong).toEqual([]);
  // A schema read empty would pass without a single query.
  expect(n).toBeGreaterThan(5000);
});

const text = (s: QueryState) => {
  const field = (n: string) => fieldOf(s.endpoint, n);
  return [apicalypse(s, field), readable(kitQuery(igdb, s, field).toRequest().body)];
};
const base = { select: ["name"], sort: null, limit: 10, offset: 0, returns: "list" as const };

test("so does every filter through a linked field, one link away", () => {
  let n = 0;
  const wrong: string[] = [];
  // The id of a linked row is the link itself: the menu offers no other.
  for (const endpoint of allEndpoints)
    for (const link of fields(endpoint).filter((f) => f.endpoint && !f.deprecated))
      for (const f of fields(link.endpoint as string).filter((x) => !x.deprecated && x.name !== "id"))
        for (const op of opsFor(f)) {
          const where = [{ id: 1, field: `${link.name}.${f.name}`, op, values: values(f, op) }];
          const [site, kit] = text({ ...base, endpoint, select: ["id"], where });
          n++;
          if (site !== kit) wrong.push(`${endpoint}.${link.name}.${f.name} ${op}: ${kit}`);
        }
  expect(wrong).toEqual([]);
  expect(n).toBeGreaterThan(10000);
});

test("so do igdb-kit's own filters and search()", () => {
  const cond = (field: string, ...v: string[]) => {
    const f = fieldOf("games", field) as FieldInfo;
    return { id: 1, field, op: opsFor(f)[0] as Op, values: v };
  };
  for (const f of KIT_FILTERS.games ?? []) {
    const lists = f.named ? [["Nintendo"], ["Nintendo Co., Ltd.", 'A "B"']] : [[]];
    for (const v of lists) {
      const where = [cond("rating"), cond(f.name, ...v)].map((c, i) => (i ? c : { ...c, values: ["80"] }));
      const [site, kit] = text({ ...base, endpoint: "games", where, search: 'zel"da' });
      expect(site).toBe(kit);
    }
  }
  expect(allEndpoints.filter(searchable).sort()).toEqual(
    ["characters", "collections", "games", "platforms", "search", "themes"].sort(),
  );
});
