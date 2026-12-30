// Try it on a reference page runs the builder's query with igdb-kit's own
// client, the way the igdb-kit code shown beside it does: the same calls,
// so the answer is what the library returns, and its Apicalypse is the
// library's own (toRequest), for the tabs that show the raw API.
import type { IGDBClient } from "../../packages/igdb-kit/src/index.ts";
import { and, QueryError } from "../../packages/igdb-kit/src/index.ts";
import { filled, noValue } from "./ops";
import { type FieldInfo, type QueryState, sortOf } from "./query";

// biome-ignore lint/suspicious/noExplicitAny: the query is built from a state checked against the schema
type AnyQuery = any;

/** A value as igdb-kit's filter of that field takes it. */
function value(f: FieldInfo | undefined, v: string, named = false): unknown {
  if (named || (f?.type === "string" && !f.endpoint)) return v;
  if (f?.type === "boolean") return v === "true";
  return Number(v);
}

/** The builder's query as igdb-kit calls, ready to run. */
export function kitQuery(igdb: IGDBClient, s: QueryState, field: (n: string) => FieldInfo | undefined) {
  let q: AnyQuery = (igdb as unknown as Record<string, AnyQuery>)[s.endpoint];
  if (!q) throw new Error(`igdb-kit has no endpoint ${s.endpoint}`);
  const sel = s.select.filter((x) => x !== "id");
  if (sel.length) q = q.select(...sel);
  if (s.search) q = q.search(s.search);
  const conds = s.where.filter(filled);
  if (conds.length)
    q = q.where((g: AnyQuery) => {
      const built = conds.map((c) => {
        const f = field(c.field);
        const values = noValue(c.op) ? [] : c.values.map((v) => value(f, v, c.op === "named"));
        // developedBy() is a filter of the row itself; the rest are methods
        // of a field, reached through its links: involved_companies.company.
        if (f?.type === "kit") return g[c.field](...values);
        const filter = c.field.split(".").reduce((x: AnyQuery, part) => x?.[part], g);
        // An address typed by hand: the form offers only what the field has.
        if (!filter?.[c.op]) throw new QueryError(`igdb-kit has no ${c.op}() on ${c.field}`);
        return filter[c.op](...values);
      });
      return built.length === 1 ? built[0] : and(...(built as Parameters<typeof and>));
    });
  const sort = sortOf(s);
  if (sort) q = q.sort(sort.field, sort.dir);
  if (s.returns === "list" || s.returns === "total") q = q.limit(s.limit);
  if (s.offset && s.returns !== "count") q = q.offset(s.offset);
  if (s.returns === "first") return q.first();
  if (s.returns === "count") return q.count();
  if (s.returns === "total") return q.withCount();
  return q;
}
