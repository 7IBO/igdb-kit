// Preview only. Runs a query on a sample of real IGDB rows captured on
// 22/12/2026, in the browser, so that Try it works without a relay. The real
// site sends the Apicalypse body to /api/try and shows IGDB's answer.
import type { Exchange } from "./exchanges";
import type { Cond, FieldInfo, QueryState } from "./query";
import { noValue } from "./query";

export { BASE } from "./base";

import { BASE } from "./base";

type Row = Record<string, unknown> & { id: number };

// The browser fetches the files beside the page; the build reads them from
// public/ to compute each page's first answer (setLoader).
let load = (path: string): Promise<unknown> => fetch(`${BASE}/${path}`).then((r) => (r.ok ? r.json() : null));
export function setLoader(fn: (path: string) => Promise<unknown>) {
  load = fn;
}

const cache = new Map<string, Promise<Map<number, Row>>>();
export function sample(endpoint: string) {
  let p = cache.get(endpoint);
  if (!p) {
    p = load(`sample/${endpoint}.json`)
      .then((list) => new Map(((list as Row[] | null) ?? []).map((r) => [r.id, r])))
      .catch(() => new Map());
    cache.set(endpoint, p);
  }
  return p;
}

let schemaP: Promise<Record<string, FieldInfo[]>> | null = null;
export function schema() {
  schemaP ??= load("schema.json")
    .then((raw) => raw as Record<string, [string, string, number, string, string, number][]>)
    .then((raw) =>
      Object.fromEntries(
        Object.entries(raw).map(([e, list]) => [
          e,
          list.map(([name, type, array, endpoint, description, deprecated]) => ({
            name,
            type,
            array: array === 1,
            endpoint: endpoint || undefined,
            description,
            deprecated: deprecated === 1,
          })),
        ]),
      ),
    );
  return schemaP;
}

export type RefRow = { id: number; [k: string]: unknown };
let refP: Promise<Record<string, RefRow[]>> | null = null;
export function refTables() {
  refP ??= load("ref.json") as Promise<Record<string, RefRow[]>>;
  return refP;
}
export function rowLabel(r: RefRow) {
  for (const k of [
    "name",
    "type",
    "status",
    "rating",
    "category",
    "description",
    "region",
    "format",
    "native_name",
  ]) {
    if (typeof r[k] === "string") return r[k] as string;
  }
  return String(r.id);
}

function asNums(v: unknown): number[] {
  if (Array.isArray(v)) return v.filter((x) => typeof x === "number") as number[];
  return typeof v === "number" ? [v] : [];
}

function test(row: Row, c: Cond, f: FieldInfo | undefined) {
  const v = row[c.field];
  if (c.op === "isNull") return v == null || (Array.isArray(v) && v.length === 0);
  if (c.op === "notNull") return !(v == null || (Array.isArray(v) && v.length === 0));
  if (f?.type === "string" && f.array) {
    const have = Array.isArray(v) ? v.map(String) : [];
    if (c.op === "any") return have.some((x) => c.values.includes(x));
    if (c.op === "all") return c.values.every((x) => have.includes(x));
    if (c.op === "none") return !have.some((x) => c.values.includes(x));
    if (c.op === "exactly") return have.length === c.values.length && c.values.every((x) => have.includes(x));
  }
  if (f?.type === "string") {
    // As in Apicalypse: ~ ignores case, = and != do not.
    const s = String(v ?? "");
    const w = c.values[0] ?? "";
    if (c.op === "contains") return s.toLowerCase().includes(w.toLowerCase());
    if (c.op === "startsWith") return s.toLowerCase().startsWith(w.toLowerCase());
    if (c.op === "endsWith") return s.toLowerCase().endsWith(w.toLowerCase());
    if (c.op === "eq") return s === w;
    if (c.op === "ne") return s !== w;
    if (c.op === "in") return c.values.includes(s);
    if (c.op === "notIn") return !c.values.includes(s);
  }
  if (f?.type === "boolean") return (Boolean(v) === (c.values[0] === "true")) === (c.op === "eq");
  const want = c.values.map(Number);
  const have = asNums(v);
  switch (c.op) {
    case "any":
    case "named":
    case "in":
      return have.some((x) => want.includes(x));
    case "all":
      return want.every((x) => have.includes(x));
    case "none":
    case "notIn":
      return !have.some((x) => want.includes(x));
    case "exactly":
      return have.length === want.length && want.every((x) => have.includes(x));
    case "eq":
      return have.length > 0 && have[0] === want[0];
    case "ne":
      return have[0] !== want[0];
  }
  if (typeof v !== "number") return false;
  const w = want[0];
  if (c.op === "gt") return v > w;
  if (c.op === "gte") return v >= w;
  if (c.op === "lt") return v < w;
  if (c.op === "lte") return v <= w;
  if (c.op === "between") return v >= w && v < (want[1] ?? w);
  return true;
}

/** One selected path ("cover.image_id"), read on a row, following links in the sample. */
async function pick(
  row: Row,
  path: string[],
  ep: string,
  all: Record<string, FieldInfo[]>,
  out: Record<string, unknown>,
  missing: Set<string>,
) {
  const [head, ...rest] = path;
  if (head === "*") {
    for (const [k, val] of Object.entries(row)) if (!(k in out)) out[k] = val;
    return;
  }
  const v = row[head];
  if (v === undefined) return;
  if (!rest.length) {
    if (!(head in out) || typeof out[head] !== "object") out[head] = v;
    return;
  }
  const f = all[ep]?.find((x) => x.name === head);
  if (!f?.endpoint) return;
  const rows = await sample(f.endpoint);
  const one = async (id: unknown, prev: unknown) => {
    if (typeof id !== "number") return prev ?? id;
    const r = rows.get(id);
    if (!r) {
      missing.add(f.endpoint!);
      return prev ?? id;
    }
    const target = (prev && typeof prev === "object" ? prev : { id }) as Record<string, unknown>;
    await pick(r, rest, f.endpoint!, all, target, missing);
    return target;
  };
  if (Array.isArray(v)) {
    const prev = Array.isArray(out[head]) ? (out[head] as unknown[]) : [];
    out[head] = await Promise.all(v.map((id, i) => one(id, prev[i])));
  } else out[head] = await one(v, out[head]);
}

/**
 * What IGDB itself answers for a query, from what igdb-kit returns for it:
 * the tabs that show the raw API show this. count() is { count } there,
 * first() a list of one, withCount() the rows (the total is a header).
 */
export function rawOf(returns: QueryState["returns"], data: unknown): unknown {
  if (returns === "count") return { count: data };
  if (returns === "first") return data == null ? [] : [data];
  if (returns === "total") return (data as { data: unknown[] }).data;
  return data;
}

export type Trace = { name: string; detail: string; ms: number; ok?: boolean };
export type Result = {
  data: unknown;
  trace: Trace[];
  count: number;
  total: number | null;
  missing: string[];
  bytes: number;
  /** The requests igdb-kit sent to IGDB, with IGDB's answers, when the docs server ran the query. */
  sent?: Exchange[];
  /** What igdb-kit threw before sending anything; `sent` then holds the query sent as written. */
  kitError?: KitError;
};

export type KitError = {
  name: string;
  message: string;
  status?: number;
  /** igdb-kit sent nothing to IGDB. */
  before: boolean;
  /** The query's fault (QueryError, NotFoundError), not IGDB's or the network's. */
  query: boolean;
  suggestions?: string[];
};

// The preview answers from the sample in a few milliseconds; it waits as long
// as a request to the relay usually takes, so the loading state is seen as
// it will be on the real site. The trace still gives the time computed.
const RELAY_MS = 450;

export async function run(s: QueryState, wait = true): Promise<Result> {
  if (wait) await new Promise((r) => setTimeout(r, RELAY_MS));
  const t0 = performance.now();
  const all = await schema();
  const fields = all[s.endpoint] ?? [];
  const field = (n: string) => fields.find((f) => f.name === n);
  const rows = [...(await sample(s.endpoint)).values()];
  const conds = s.where.filter((c) => noValue(c.op) || c.values.length);
  let list = rows.filter((r) => conds.every((c) => test(r, c, field(c.field))));
  const total = list.length;
  if (s.sort) {
    const { field: sf, dir } = s.sort;
    const k = dir === "asc" ? 1 : -1;
    list = [...list].sort((a, b) => {
      const x = a[sf] as number | string | undefined;
      const y = b[sf] as number | string | undefined;
      if (x == null) return 1;
      if (y == null) return -1;
      return x < y ? -k : x > y ? k : 0;
    });
  }
  const trace: Trace[] = [];
  if (s.returns === "count") {
    // igdb-kit's count() returns the number; IGDB's body is { count }.
    const data = total;
    trace.push({
      name: `POST /${s.endpoint}/count`,
      detail: `${total} in the sample.`,
      ms: Math.round(performance.now() - t0),
      ok: true,
    });
    return { data, trace, count: 1, total, missing: [], bytes: JSON.stringify(data).length };
  }
  const page = s.returns === "first" ? list.slice(0, 1) : list.slice(s.offset, s.offset + s.limit);
  const missing = new Set<string>();
  // With no field asked, IGDB sends the id alone.
  const select = s.select.filter((f) => f !== "id");
  const data = await Promise.all(
    page.map(async (r) => {
      const out: Record<string, unknown> = { id: r.id };
      for (const p of select) await pick(r, p.split("."), s.endpoint, all, out, missing);
      return out;
    }),
  );
  const body = s.returns === "first" ? (data[0] ?? null) : data;
  const bytes = JSON.stringify(body).length;
  const noun = s.endpoint.replace(/_/g, " ");
  trace.push({
    name: `POST /${s.endpoint}`,
    detail: `${data.length} ${noun}${s.returns === "total" ? ` of ${total}` : ""}, ${(bytes / 1024).toFixed(1)} kB.`,
    ms: Math.round(performance.now() - t0),
    ok: true,
  });
  return {
    data:
      s.returns === "total"
        ? { data, total, offset: s.offset, limit: s.limit, hasMore: s.offset + data.length < total }
        : body,
    trace,
    count: data.length,
    total,
    missing: [...missing],
    bytes,
  };
}
