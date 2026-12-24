// What one Try it brings back to the page, and what the page says of it.
import type { Exchange } from "./exchanges";
import { type FieldInfo, type QueryState, searchNote } from "./query";
import { count, plural } from "./summary";

/** One call igdb-kit made, or that its cache answered. */
export type Trace = { name: string; detail: string; ms: number; size: string; cached: boolean };
export type Result = {
  data: unknown;
  trace: Trace[];
  count: number;
  total: number | null;
  /** The requests igdb-kit sent to IGDB, with IGDB's answers. */
  sent: Exchange[];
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

type FieldOf = (name: string) => FieldInfo | undefined;

/**
 * What the shown view is made of, in the foot's bubble: igdb-kit's value,
 * then what IGDB sends for the same query. One line each, so that going
 * from one tab to the other shows what changes.
 */
export const SHAPE: Record<QueryState["returns"], [kit: string, raw: string]> = {
  list: ["Row[]", "Row[]"],
  first: ["Row | null", "Row[], of one"],
  count: ["number", "{ count }"],
  total: ["{ data, total, hasMore, … }", "Row[]"],
};

/** Why an answer has no row: a page past the end is not a query without a match. */
export function emptyReason(q: QueryState, total: number | null, field: FieldOf) {
  if (total && q.limit === 0) return `limit is 0. ${count(total)} match.`;
  if (total && q.offset >= total)
    return `Past the last row: ${count(total)} match, and offset is ${count(q.offset)}.`;
  const none = `No ${q.endpoint.replace(/_/g, " ")} match`;
  if (!q.search) return `${none}. Loosen a condition.`;
  const note = searchNote(q, field);
  if (note) return note;
  const or = q.where.length ? ", or loosen a condition" : "";
  return `${none} “${q.search}”. IGDB looks for whole words, all of them: check the spelling${or}.`;
}

/** The rows of an answer in the foot's words: where they stand, and of how many. */
export function rowsSummary(q: QueryState, res: Result) {
  if (q.returns === "count") return plural(res.total ?? 0, "match", "matches");
  if (q.returns === "first") return res.count ? "1 row" : "no row";
  if (!res.count) return "0 rows";
  const range = `${count(q.offset + 1)}–${count(q.offset + res.count)}`;
  return res.total === null ? range : `${range} of ${count(res.total)}`;
}

/** The rows of an answer, however igdb-kit gives them: a list, one row, or beside their total. */
function rowsOf(data: unknown): Record<string, unknown>[] {
  const inner = (data as { data?: unknown } | null)?.data;
  const rows = Array.isArray(data) ? data : Array.isArray(inner) ? inner : data ? [data] : [];
  return typeof rows[0] === "object" ? rows : [];
}

/**
 * IGDB leaves out a field a row has no value for, rather than sending null:
 * rows of one answer can differ, which reads as a bug unless said.
 */
export function gapsOf(data: unknown) {
  const rows = rowsOf(data);
  if (rows.length < 2) return null;
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r ?? {})))];
  const short = rows.filter((r) => keys.some((k) => !(k in (r ?? {}))));
  if (!short.length) return null;
  const missing = keys.filter((k) => short.some((r) => !(k in (r ?? {}))));
  return { of: missing, rows: short.length };
}

/** Fields asked for that no row of the answer has, with what IGDB's counts say of them. */
export function absent(q: QueryState, data: unknown, field: FieldOf) {
  const rows = rowsOf(data);
  if (!rows.length) return [];
  return [...new Set(q.select.map((p) => p.split(".")[0] as string))]
    .filter((n) => n !== "*" && n !== "id" && !rows.some((r) => n in r))
    .flatMap((n) => field(n) ?? []);
}
