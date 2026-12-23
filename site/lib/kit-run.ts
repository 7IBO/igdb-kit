// Try it on a reference page runs the builder's query with igdb-kit's own
// client, the way the igdb-kit code shown beside it does: the same calls,
// so the answer is what the library returns, and its Apicalypse is the
// library's own (toRequest), for the tabs that show the raw API.
import type { IGDBClient } from "../../packages/igdb-kit/src/index.ts";
import { and } from "../../packages/igdb-kit/src/index.ts";
import { type FieldInfo, noValue, type QueryState } from "./query";

type Filter = Record<string, (...v: unknown[]) => unknown>;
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
  const conds = s.where.filter((c) => noValue(c.op) || c.values.length);
  if (conds.length)
    q = q.where((g: Record<string, Filter>) => {
      const built = conds.map((c) => {
        const filter = g[c.field];
        const method = filter?.[c.op];
        if (!method) throw new Error(`igdb-kit has no ${c.op}() on ${c.field}`);
        const f = field(c.field);
        return method.apply(filter, noValue(c.op) ? [] : c.values.map((v) => value(f, v, c.op === "named")));
      });
      return built.length === 1 ? built[0] : and(...(built as Parameters<typeof and>));
    });
  if (s.sort && s.returns !== "count") q = q.sort(s.sort.field, s.sort.dir);
  if (s.returns === "list" || s.returns === "total") {
    q = q.limit(s.limit);
    if (s.offset) q = q.offset(s.offset);
  }
  if (s.returns === "first") return q.first();
  if (s.returns === "count") return q.count();
  if (s.returns === "total") return q.withCount();
  return q;
}
