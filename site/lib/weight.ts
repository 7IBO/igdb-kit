// What an answer will weigh, before it is asked: a link inside a link
// multiplies its rows, and nothing on the page said that companies.developed.*
// brings 47 games for each company. IGDB stops at 10 MB, or after 29 s. Read
// from data/fill.json, on the rows people try: an order of size, not a sum.
import { mainField, type Schema } from "./links";
import type { QueryState } from "./query";

/** IGDB refuses an answer above this. */
export const CAP = 10_000_000;
/** From here an answer takes seconds, and is said to be heavy before it runs. */
export const HEAVY = 1_500_000;

type Tree = Map<string, Tree>;
const treeOf = (select: string[]) => {
  const tree: Tree = new Map();
  for (const p of select) {
    let t = tree;
    for (const part of p.split(".")) {
      const next: Tree = t.get(part) ?? new Map();
      t.set(part, next);
      t = next;
    }
  }
  return tree;
};

/** The mean weight of one row of a table, in bytes, with these fields. */
function row(all: Schema, endpoint: string, tree: Tree): number {
  let n = 14; // {"id":123456},
  for (const f of all[endpoint] ?? []) {
    const inside = tree.get(f.name);
    if (inside?.size && f.endpoint) {
      const rows = f.array ? (f.lists?.[2] ?? 1) : f.bytes ? 1 : 0;
      n += rows * row(all, f.endpoint, inside) + f.name.length + 5;
    } else if (inside || tree.has("*")) n += f.bytes ?? 0;
  }
  return n;
}

/** The weight of the answer to a query, in bytes. */
export function weightOf(all: Schema, s: Pick<QueryState, "endpoint" | "select" | "limit" | "returns">) {
  if (s.returns === "count") return 0;
  return (s.returns === "first" ? 1 : s.limit) * row(all, s.endpoint, treeOf(s.select));
}

/**
 * The same query with less in it: whole objects give way to the field that
 * names them, the heaviest first, until the answer is a light one. Null when
 * the rows asked for are what weighs.
 */
export function lighter(all: Schema, s: QueryState): string[] | null {
  let select = s.select;
  for (;;) {
    const cuts = select
      .filter((p) => p.endsWith(".*"))
      .map((p) => {
        const parts = p.split(".").slice(0, -1);
        let [table, via] = [s.endpoint, ""];
        for (const part of parts) {
          via = `${table}.${part}`;
          table = all[table]?.find((f) => f.name === part)?.endpoint ?? "";
        }
        const main = mainField(table, via);
        const to = `${parts.join(".")}.${main}`;
        const next = [...new Set(select.map((x) => (x === p ? to : x)))];
        return { next, w: weightOf(all, { ...s, select: next }) };
      })
      .sort((a, b) => a.w - b.w);
    const best = cuts[0];
    if (!best || best.w >= weightOf(all, { ...s, select })) break;
    select = best.next;
    if (best.w < HEAVY) break;
  }
  return select === s.select ? null : select;
}

/** How many rows of the same query stay light: 25, 10, 5 or 1. */
export function fewer(all: Schema, s: QueryState): number | null {
  const one = weightOf(all, { ...s, limit: 1 });
  const n = [100, 50, 25, 10, 5, 3, 1].find((x) => x < s.limit && x * one < HEAVY);
  return n ?? (s.limit > 1 ? 1 : null);
}
