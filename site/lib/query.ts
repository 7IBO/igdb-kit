// The query Try it builds: the types of its fields, its state, and what is
// read of it from an address or a request.
import { KIT_FILTERS, noValue, OP_LABEL, opsFor } from "./ops";
import { slim } from "./select";

export type FieldInfo = {
  name: string;
  type: string;
  array: boolean;
  endpoint?: string;
  description: string;
  deprecated: boolean;
  /** A link to a large table with names: offered igdb-kit's named(). */
  named?: boolean;
  /** How many of the table's rows IGDB fills it on, of how many. */
  filled?: [number, number];
  /** On no row at all: IGDB lists it and never fills it. */
  empty?: boolean;
  /** What IGDB's docs leave out, and the field to take instead when there is a better one. */
  advice?: string;
  use?: string;
  /** A list: how many rows it holds on the rows people try, usually, at most and on average. */
  lists?: [usual: number, most: number, mean: number];
  /** What it weighs in a row, in bytes, on average. */
  bytes?: number;
};

/** A field's type as the menus show it: a link names its table. */
export const typeHint = (f: FieldInfo) =>
  f.type === "kit"
    ? "igdb-kit filter"
    : f.endpoint
      ? `${f.endpoint}${f.array ? " ids" : " id"}`
      : `${f.type}${f.array ? "[]" : ""}`;

export type Op =
  | "eq"
  | "ne"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "contains"
  | "startsWith"
  | "endsWith"
  | "between"
  | "any"
  | "all"
  | "none"
  | "exactly"
  | "named"
  | "in"
  | "notIn"
  | "isNull"
  | "notNull";

export type Cond = { id: number; field: string; op: Op; values: string[] };
/** The number of a condition added to these. */
export const nextId = (where: Cond[]) => Math.max(0, ...where.map((c) => c.id)) + 1;
export type Returns = "list" | "first" | "count" | "total";
export type QueryState = {
  endpoint: string;
  /** Words to look for, on the tables IGDB can search: it then sets the order of the rows. */
  search?: string;
  select: string[];
  where: Cond[];
  sort: { field: string; dir: "asc" | "desc" } | null;
  limit: number;
  offset: number;
  returns: Returns;
};

/** A link written by hand holds [167] as often as ["167"]: both are the same condition. */
function plainValues(x: unknown): unknown {
  const s = x as { where?: unknown } | null;
  if (!s || typeof s !== "object" || !Array.isArray(s.where)) return x;
  const text = (v: unknown) => (typeof v === "number" || typeof v === "boolean" ? String(v) : v);
  const where = s.where.map((c) => {
    if (!c || typeof c !== "object" || !("values" in c)) return c;
    return { ...c, values: Array.isArray(c.values) ? c.values.map(text) : c.values };
  });
  return { ...s, where };
}

/** The longest text a condition takes: with a longer one, its link opens nothing. */
export const LONGEST = 500;

/**
 * A query read from outside (the address, a request), or null when it is
 * not one the builder writes: a wrong shape answered 500 on the server.
 * Field names are left to igdb-kit, which says what is wrong with them.
 */
export function checkState(x: unknown): QueryState | null {
  const s = plainValues(x) as Partial<QueryState> | null;
  const text = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;
  const whole = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;
  /** A name that the object has of its own: "constructor" is in every object, ["eq"] reads as "eq". */
  const among = (of: object, v: unknown) => typeof v === "string" && Object.hasOwn(of, v);
  if (!s || typeof s !== "object" || !text(s.endpoint, 60)) return null;
  if (!Array.isArray(s.select) || s.select.length > 100 || !s.select.every((f) => text(f, 200))) return null;
  if (!Array.isArray(s.where) || s.where.length > 30) return null;
  for (const c of s.where)
    if (
      !c ||
      !text(c.field, 100) ||
      !among(OP_LABEL, c.op) ||
      !Array.isArray(c.values) ||
      c.values.length > 500 ||
      !c.values.every((v) => text(v, LONGEST))
    )
      return null;
  if (s.sort != null && !(text(s.sort.field, 100) && ["asc", "desc"].includes(s.sort.dir))) return null;
  if (!whole(s.limit) || !whole(s.offset)) return null;
  if (!["list", "first", "count", "total"].includes(s.returns as string)) return null;
  if (s.search !== undefined && !text(s.search, 200)) return null;
  // igdb-kit's own filters have one operator each, whatever the link says.
  const kit = (among(KIT_FILTERS, s.endpoint) && KIT_FILTERS[s.endpoint]) || [];
  const where = s.where.map((c) => {
    const f = kit.find((k) => k.name === c.field);
    return f ? { ...c, op: opsFor(f)[0] ?? c.op } : c;
  });
  return { ...(s as QueryState), where, select: slim(s.select) };
}

/**
 * What to say of a search whose conditions IGDB does not filter as it does
 * without one, or null. It gives no error. Measured in December 2026 on the
 * 375 games of "zelda", against the same games read by their ids:
 * - a condition two links away loses rows or all of them, on 8 paths of 9:
 *   the company named "Nintendo" gives nothing, by its id every row;
 * - "not equal" on a field of one value leaves out the rows where it is empty.
 */
export function searchNote(
  s: Pick<QueryState, "search" | "where">,
  field: (path: string) => FieldInfo | undefined,
): string | null {
  if (!s.search) return null;
  const said = s.where.filter((c) => noValue(c.op) || c.values.length > 0);
  const far = said.find((c) => c.field.split(".").length > 2);
  if (far) {
    const link = far.field.slice(0, far.field.lastIndexOf("."));
    return `With search, IGDB leaves rows out, or all of them, for a condition two links away as ${far.field}. Put it on ${link}, or take search out and filter on the name.`;
  }
  const not = said.find((c) => (c.op === "ne" || c.op === "notIn") && !field(c.field)?.array);
  return not
    ? `With search, IGDB also leaves out the rows where ${not.field} is empty. In code, or(isNull(), ${not.op}()) keeps them.`
    : null;
}

/** The sort a query sends: none for a count, nor with search, whose order IGDB sets. */
export const sortOf = (s: QueryState) => (s.returns === "count" || s.search ? null : s.sort);
