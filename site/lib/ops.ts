// The operators of a condition: which ones a field takes, how the form,
// igdb-kit and Apicalypse write each, and the values they hold.
import type { Cond, FieldInfo, Op } from "./query";

/**
 * The operator as the form shows it, the same whatever the code tab: a
 * symbol where there is one, else words. Its bubble gives igdb-kit's
 * method and the Apicalypse it writes.
 */
export const OP_LABEL: Record<Op, string> = {
  eq: "=",
  ne: "≠",
  gt: ">",
  gte: "≥",
  lt: "<",
  lte: "≤",
  contains: "contains",
  startsWith: "starts with",
  endsWith: "ends with",
  between: "between",
  any: "any of",
  all: "all of",
  none: "none of",
  exactly: "exactly",
  named: "named",
  in: "in",
  notIn: "not in",
  isNull: "is empty",
  notNull: "is set",
};

/** The Apicalypse each operator writes, for its bubble. */
const OP_API: Record<Op, string> = {
  eq: "=",
  ne: "!=",
  gt: ">",
  gte: ">=",
  lt: "<",
  lte: "<=",
  contains: '~ *"x"*',
  startsWith: '~ "x"*',
  endsWith: '~ *"x"',
  between: ">= a & < b",
  any: "= (a, b)",
  all: "= [a, b]",
  none: "!= (a, b)",
  exactly: "= {a, b}",
  named: '.name ~ "x", then = (ids)',
  in: "= (a, b)",
  notIn: "!= (a, b)",
  isNull: "= null",
  notNull: "!= null",
};

/** The decimal IGDB sorts by and does not filter: popularity_primitives.value. */
const sortOnly = (f: FieldInfo) => f.type === "number" && f.name === "value";

/** What igdb-kit writes for an operator on this field: IGDB takes some lists in another form. */
export function opApi(op: Op, f: FieldInfo | undefined): string {
  if (f?.name === "checksum" && (op === "eq" || op === "ne")) return `${OP_API[op]} ("x")`;
  if (f?.type === "number" && op === "in") return "= a | = b";
  if (f?.type === "number" && op === "notIn") return "!= a & != b";
  if (f?.type === "string" && f.array && op === "any") return '= ["a"] | = ["b"]';
  if (f?.type === "string" && f.array && op === "none") return '!= ["a"] & != ["b"]';
  return OP_API[op];
}

/** What IGDB does not do with this field, for the bubble of its operators. */
export function opNote(op: Op, f: FieldInfo | undefined): string {
  if (!f) return "";
  if (sortOnly(f)) return " IGDB filters this field in no other way: sort by it instead.";
  return f.type === "number" && !noValue(op) ? " Whole numbers only: IGDB refuses decimals here." : "";
}

/** What each operator keeps, for its bubble. */
export const OP_HELP: Record<Op, string> = {
  eq: "Equal to the value.",
  ne: "Not equal to the value.",
  gt: "Greater than the value.",
  gte: "At least the value.",
  lt: "Less than the value.",
  lte: "At most the value.",
  contains: "Contains the text, ignoring case.",
  startsWith: "Starts with the text, ignoring case.",
  endsWith: "Ends with the text, ignoring case.",
  between: "From the first date, up to the second, which is left out.",
  any: "Holds at least one of the values.",
  all: "Holds all of the values.",
  none: "Holds none of the values.",
  exactly: "Holds these values and no other.",
  named:
    "Points to a row with one of these names. igdb-kit looks the names up first, then filters on their ids.",
  in: "Equal to one of the values.",
  notIn: "Equal to none of the values.",
  isNull: "Has no value.",
  notNull: "Has a value.",
};

/**
 * igdb-kit's own filters, offered with the fields of a condition: what a
 * person asks of games first, and IGDB has no field for. Their type is
 * "kit"; the others (releasedIn, supportsLanguage, playableTogether) take
 * more than one kind of value and are in the guides.
 */
export const KIT_FILTERS: Record<string, FieldInfo[]> = {
  games: [
    {
      name: "developedBy",
      type: "kit",
      array: false,
      named: true,
      deprecated: false,
      description:
        "The games a studio developed, by its full name. igdb-kit looks the name up, then filters on its id.",
    },
    {
      name: "publishedBy",
      type: "kit",
      array: false,
      named: true,
      deprecated: false,
      description:
        "The games a company published, in any region, by its full name. igdb-kit looks the name up, then filters on its id.",
    },
    {
      name: "mainGames",
      type: "kit",
      array: false,
      deprecated: false,
      description:
        "Full games only, as a catalog lists them: no DLC, mod, bundle or edition, no adult game, none cancelled.",
    },
  ],
};

export function opsFor(f: FieldInfo): Op[] {
  if (f.type === "kit") return [f.named ? "named" : "notNull"];
  // A large table (franchises, companies) is chosen by name: nobody knows
  // its ids, and igdb-kit looks the names up. A reference table needs no
  // such step, its names are in the picker and its ids are an enum.
  const byName: Op[] = f.named ? ["named"] : [];
  if (f.type === "relation" && f.array)
    return [...byName, "any", "all", "none", "exactly", "notNull", "isNull"];
  // IGDB compares a checksum in full, and popularity_primitives.value, a
  // decimal, with nothing at all: measured with every operator.
  if (f.name === "checksum") return ["eq", "in", "ne", "notIn", "notNull", "isNull"];
  if (sortOnly(f)) return ["notNull", "isNull"];
  // One linked row: "is" first, "is one of" for several.
  if (f.type === "relation") return [...byName, "eq", "in", "ne", "notIn", "notNull", "isNull"];
  // An array is tested on its members, whatever their type.
  if (f.array) return ["any", "all", "none", "exactly", "notNull", "isNull"];
  if (f.type === "string")
    return ["contains", "eq", "startsWith", "endsWith", "ne", "in", "notIn", "notNull", "isNull"];
  // The operators of TimestampFilter; in and not in, which match exact
  // seconds, help nobody choosing a date.
  if (f.type === "timestamp") return ["gte", "lt", "between", "gt", "lte", "eq", "ne", "notNull", "isNull"];
  if (f.type === "boolean") return ["eq", "ne", "notNull", "isNull"];
  // The operators of igdb-kit's NumberFilter, in the order they are used.
  return ["gte", "lte", "gt", "lt", "eq", "ne", "in", "notIn", "notNull", "isNull"];
}

export const isList = (op: Op) => ["any", "all", "none", "exactly", "in", "notIn"].includes(op);
export const noValue = (op: Op) => op === "isNull" || op === "notNull";
/**
 * Whether a condition has all its values. One still being filled in stays
 * out of the query and its code: "between" with one date sent a range from
 * that date to itself, which matches nothing.
 */
export const filled = (c: Pick<Cond, "op" | "values">) =>
  noValue(c.op) ||
  (c.op === "between" ? Boolean(c.values[0] && c.values[1]) : c.values.some((v) => v !== ""));
/**
 * A list typed with commas. A value that holds one goes in quotes, as in a
 * CSV file: "Nintendo Co., Ltd." is one company.
 */
export const splitList = (text: string) =>
  [...text.matchAll(/\s*(?:"([^"]*)"|([^,]*))\s*(?:,|$)/g)]
    .map((m) => (m[1] ?? m[2] ?? "").trim())
    .filter(Boolean);
export const joinList = (values: string[]) => values.map((v) => (v.includes(",") ? `"${v}"` : v)).join(", ");
/** What is wrong with a value typed or read from the address, or null. */
export function valueError(f: FieldInfo | undefined, op: Op, v: string): string | null {
  if (!f || op === "named" || f.type === "boolean" || (f.type === "string" && !f.endpoint)) return null;
  if (/^-?\d+$/.test(v)) return null;
  if (f.endpoint) return `"${v}" is not an id: ${f.name} takes the numeric ids of ${f.endpoint}`;
  if (f.type === "timestamp") return `"${v}" is not a date: write it year-month-day, as 2024-01-01`;
  return Number.isFinite(Number(v)) && v.trim()
    ? `${f.name} ${OP_LABEL[op]} ${v}: IGDB refuses decimals in a filter, use a whole number`
    : `"${v}" is not a number: ${f.name} takes whole numbers in a filter`;
}
/** Operators that take one value: switching to one keeps the first value only. */
export const oneValue = (op: Op) => !isList(op) && !noValue(op) && op !== "between";
const SEVERAL: Partial<Record<Op, Op>> = { eq: "in", ne: "notIn" };
/** What the values given ask for: with a second one, "is" becomes "is one of". */
export const opFor = (op: Op, values: string[]): Op => (values.length > 1 ? (SEVERAL[op] ?? op) : op);
