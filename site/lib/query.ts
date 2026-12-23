// The state of the query builder, and the code it turns into. Shared by the
// builder, the code panel and the preview's engine.

import { setsOf } from "./sets";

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
// What mainGames() writes, held to the library's own by a test.
const MAIN_GAMES =
  "game_type = (0,2,4,8,9,10,11) & version_parent = null & themes != (42) & (game_status = null | game_status != (5,6,7))";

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

/**
 * What already brings a field, or null. IGDB gives a path one shape: with
 * forks.name or forks.* asked, forks is an object, and forks alone (its
 * ids) changes nothing in the answer; forks.* brings forks.name too.
 */
export function broughtBy(select: string[], path: string): string | null {
  const star = `${path.slice(0, path.lastIndexOf(".") + 1)}*`;
  if (path !== star && select.includes(star)) return star;
  return select.find((p) => p.startsWith(`${path}.`)) ?? null;
}

/** The fields of a query without those another one brings, each once. */
export const slim = (select: string[]) =>
  select.filter((p, i) => select.indexOf(p) === i && broughtBy(select, p) === null);

/**
 * A field chosen in the menu: out when it was in, else in the place of what
 * it brings. A link chosen for its ids alone takes the place of the fields
 * chosen inside it, since an answer cannot hold both.
 */
export function pickField(select: string[], path: string): string[] {
  if (select.includes(path)) return select.filter((p) => p !== path);
  const inside = (p: string) => p.startsWith(`${path}.`);
  const at = select.findIndex((p) => inside(p) || broughtBy([path], p) !== null);
  const rest = select.filter((p) => !inside(p));
  return slim(at < 0 ? [...rest, path] : rest.toSpliced(Math.min(at, rest.length), 0, path));
}

/**
 * A query read from outside (the address, a request), or null when it is
 * not one the builder writes: a wrong shape answered 500 on the server.
 * Field names are left to igdb-kit, which says what is wrong with them.
 */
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

/** Several fields brought in at once, never taking one out: igdb-kit's list for a link. */
const addFields = (select: string[], paths: readonly string[]) =>
  paths.reduce<string[]>(
    (have, p) => (have.includes(p) || broughtBy(have, p) ? have : pickField(have, p)),
    select,
  );

/** A choice of the menu: one field, or igdb-kit's list for a link, in or out as a whole. */
export const choose = (select: string[], choice: string | readonly string[]) =>
  typeof choice === "string"
    ? pickField(select, choice)
    : choice.every((p) => select.includes(p))
      ? select.filter((p) => !choice.includes(p))
      : addFields(select, choice);

export function checkState(x: unknown): QueryState | null {
  const s = plainValues(x) as Partial<QueryState> | null;
  const text = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;
  const whole = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;
  if (!s || typeof s !== "object" || !text(s.endpoint, 60)) return null;
  if (!Array.isArray(s.select) || s.select.length > 100 || !s.select.every((f) => text(f, 200))) return null;
  if (!Array.isArray(s.where) || s.where.length > 30) return null;
  for (const c of s.where)
    if (
      !c ||
      !text(c.field, 100) ||
      !Object.hasOwn(OP_LABEL, String(c.op)) ||
      !Array.isArray(c.values) ||
      c.values.length > 500 ||
      !c.values.every((v) => text(v, 500))
    )
      return null;
  if (s.sort != null && !(text(s.sort.field, 100) && ["asc", "desc"].includes(s.sort.dir))) return null;
  if (!whole(s.limit) || !whole(s.offset)) return null;
  if (!["list", "first", "count", "total"].includes(String(s.returns))) return null;
  if (s.search !== undefined && !text(s.search, 200)) return null;
  // igdb-kit's own filters have one operator each, whatever the link says.
  const kit = KIT_FILTERS[s.endpoint] ?? [];
  const where = s.where.map((c) => {
    const f = kit.find((k) => k.name === c.field);
    return f ? { ...c, op: opsFor(f)[0] ?? c.op } : c;
  });
  return { ...(s as QueryState), where, select: slim(s.select) };
}

/**
 * What to say of a search whose conditions IGDB does not filter as it does
 * without one, or null. It gives no error. Measured on 23/12 on the 375 games
 * of "zelda", against the same games read by their ids:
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

const q = (s: string) => JSON.stringify(s);
/** The sort a query sends: none for a count, nor with search, whose order IGDB sets. */
export const sortOf = (s: QueryState) => (s.returns === "count" || s.search ? null : s.sort);
const num = (s: string) => (s.trim() === "" || Number.isNaN(Number(s)) ? null : Number(s));

/** A value as igdb-kit takes it: a quoted name, a number, a date string. */
function kitValue(f: FieldInfo | undefined, v: string, op?: Op) {
  if (op === "named") return q(v);
  if (f?.type === "string") return q(v);
  if (f?.type === "boolean") return v === "true" ? "true" : "false";
  // A date igdb-kit reads as text, one of its gifts over the raw API; a
  // time of day stays in seconds.
  if (f?.type === "timestamp") {
    // Before 1970 the seconds are negative: IGDB has games that old.
    if (!/^-?\d+$/.test(v)) return q(v);
    const n = Number(v);
    return n % 86400 === 0 ? q(new Date(n * 1000).toISOString().slice(0, 10)) : v;
  }
  return num(v) === null ? q(v) : v;
}

/** The enum value igdb-kit generates for an id of a reference table, or null. */
export type ConstOf = (field: string, id: string) => { name: string; key: string } | null;

/** igdb-kit's enums, by reference table: `platforms` is `Platform`, its keys by id. */
export type Consts = Record<string, { name: string; keys: Record<string, string> }>;

/**
 * The enum of a field's values. Enums are kept by table, so a field
 * takes that of the table it points to (`game_type` that of `game_types`).
 */
export function constsOf(consts: Consts, field: (n: string) => FieldInfo | undefined): ConstOf {
  return (f, id) => {
    const t = consts[field(f)?.endpoint ?? f] ?? consts[f];
    const key = t?.keys[id];
    return t && key ? { name: t.name, key } : null;
  };
}

/** igdb-kit's field lists the query holds whole. */
const setsIn = (s: QueryState) =>
  setsOf(s.endpoint).filter((x) => x.paths.every((p) => s.select.includes(p)));

/** The fields as the form shows them: a list igdb-kit ships is one pill, as it is one word of the code. */
export function pills(s: QueryState): { label: string; paths: readonly string[]; gives?: string }[] {
  const sets = setsIn(s);
  const out = new Map<string, { label: string; paths: readonly string[]; gives?: string }>();
  for (const p of s.select) {
    if (p === "id") continue;
    const set = sets.find((x) => x.paths.includes(p));
    if (set) out.set(set.call, { label: set.call, paths: set.paths, gives: set.gives });
    else out.set(p, { label: p, paths: [p] });
  }
  return [...out.values()];
}

/** The fields as code: a list igdb-kit ships is written by its name, where its first field stood. */
function spelled(s: QueryState): string[] {
  const sets = setsIn(s);
  const out: string[] = [];
  for (const p of s.select) {
    if (p === "id") continue;
    const set = sets.find((x) => x.paths.includes(p));
    const text = set ? `...${set.call}` : q(p);
    if (!out.includes(text)) out.push(text);
  }
  return out;
}

export function kitCode(s: QueryState, field: (n: string) => FieldInfo | undefined, constOf: ConstOf) {
  const used = new Set<string>();
  const value = (c: Cond, v: string) => {
    const k = constOf(c.field, v);
    if (!k || c.op === "named") return kitValue(field(c.field), v, c.op);
    used.add(k.name);
    return `${k.name}.${k.key}`;
  };
  const camel = (t: string) => t.replace(/_(.)/g, (_, c) => c.toUpperCase());
  const name =
    s.returns === "count" ? "count" : s.returns === "first" ? camel(singular(s.endpoint)) : camel(s.endpoint);
  const head = `const ${name} = await igdb.${s.endpoint}`;
  const lines: string[] = [];
  if (s.returns !== "count") {
    const sel = spelled(s);
    // One line while it reads in one glance, then names packed into lines
    // of at most 52 characters, so that a phone reads it without scrolling.
    if (sel.join(", ").length <= 48) {
      if (sel.length) lines.push(`  .select(${sel.join(", ")})`);
    } else {
      lines.push("  .select(");
      let row: string[] = [];
      for (const n of sel) {
        if (row.length && `    ${[...row, n].join(", ")},`.length > 52) {
          lines.push(`    ${row.join(", ")},`);
          row = [];
        }
        row.push(n);
      }
      if (row.length) lines.push(`    ${row.join(", ")},`);
      lines.push("  )");
    }
  }
  if (s.search) lines.push(`  .search(${q(s.search)})`);
  // Named after the table, as in the guides: g for games, r for release_dates.
  const row = s.endpoint[0];
  const conds = s.where.filter(filled).map((c) => {
    const vals = c.values.map((v) => value(c, v));
    const own = field(c.field)?.type === "kit";
    const head = `    ${row}.${c.field}${own ? "" : `.${c.op}`}(`;
    // Past 56 characters the call goes one value a line, so that a phone
    // reads it without scrolling sideways.
    if (head.length + vals.join(", ").length > 56 && vals.length > 1) {
      return [head, ...vals.map((v) => `      ${v},`), "    ),"].join("\n");
    }
    return `${head}${noValue(c.op) ? "" : vals.join(", ")}),`;
  });
  // One condition is passed as is; several go in and(), as igdb-kit takes them.
  if (conds.length === 1) lines.push(`  .where((${row}) => ${conds[0]?.trim().replace(/,$/, "")})`);
  else if (conds.length) {
    used.add("and");
    lines.push(
      `  .where((${row}) =>`,
      "    and(",
      ...conds.map((c) => c.replace(/^ {4}/gm, "      ")),
      "    ),",
      "  )",
    );
  }
  const sort = sortOf(s);
  if (sort) lines.push(`  .sort(${q(sort.field)}, ${q(sort.dir)})`);
  if (s.returns === "list" || s.returns === "total") lines.push(`  .limit(${s.limit})`);
  if (s.offset && s.returns !== "count") lines.push(`  .offset(${s.offset})`);
  if (s.returns === "first") lines.push("  .first()");
  if (s.returns === "count") lines.push("  .count()");
  if (s.returns === "total") lines.push("  .withCount()");
  lines[lines.length - 1] += ";";
  const from = (names: Iterable<string>, path: string) => {
    const list = [...names].sort();
    return list.length ? [`import { ${list.join(", ")} } from "${path}";`] : [];
  };
  const imports = [
    ...from(used, "igdb-kit"),
    ...from(s.returns === "count" ? [] : setsIn(s).map((x) => x.call.replace(/\(.*/, "")), "igdb-kit/game"),
  ];
  return [...imports, ...(imports.length ? [""] : []), head, ...lines].join("\n");
}

/** The Apicalypse body sent to IGDB: values of linked fields are already ids. */
export function apicalypse(s: QueryState, field: (n: string) => FieldInfo | undefined) {
  const parts: string[] = [];
  // As igdb-kit writes it: IGDB always sends the id, so it is not asked for,
  // and with no field at all, the rows hold their id alone.
  const asked = s.select.filter((f) => f !== "id");
  if (s.returns !== "count" && asked.length) parts.push(`fields ${asked.join(",")};`);
  const conds = s.where.filter(filled);
  // One of igdb-kit's filters writes several conditions, held together.
  const held = (text: string) => (conds.length > 1 ? `(${text})` : text);
  const w = conds.map((c) => {
    const f = field(c.field);
    if (f?.type === "kit") {
      if (c.field === "mainGames") return held(MAIN_GAMES);
      const each = c.values.map((v) => `involved_companies.company.name ~ ${q(v)}`);
      const names = each.length > 1 ? `(${each.join(" | ")})` : each[0];
      return held(
        `${names} & involved_companies.${c.field === "developedBy" ? "developer" : "publisher"} = true`,
      );
    }
    const vals = c.values.map((v) => (f?.type === "string" ? q(v) : v));
    const list = vals.join(",");
    // The fields IGDB takes in another form, one comparison per value.
    const each = (join: "|" | "&", write: (v: string) => string) => {
      const all = vals.map((v) => `${c.field} ${write(v)}`).join(` ${join} `);
      return vals.length > 1 ? held(all) : all;
    };
    const texts = f?.type === "string" && f.array;
    const decimal = f?.type === "number";
    switch (c.op) {
      case "isNull":
        return `${c.field} = null`;
      case "notNull":
        return `${c.field} != null`;
      case "contains":
        return `${c.field} ~ *${q(c.values[0] ?? "")}*`;
      case "startsWith":
        return `${c.field} ~ ${q(c.values[0] ?? "")}*`;
      case "endsWith":
        return `${c.field} ~ *${q(c.values[0] ?? "")}`;
      case "named": {
        // What toRequest() writes: the names, matched on the linked table.
        // igdb-kit sends ids instead, once it has looked them up.
        const each = c.values.map((v) => `${c.field}.name ~ ${q(v)}`);
        return each.length > 1 ? `(${each.join(" | ")})` : (each[0] ?? "");
      }
      case "any":
      case "in":
        if (texts) return each("|", (v) => `= [${v}]`);
        if (decimal) return each("|", (v) => `= ${v}`);
        return `${c.field} = (${list})`;
      case "all":
        return `${c.field} = [${list}]`;
      case "none":
      case "notIn":
        if (texts) return each("&", (v) => `!= [${v}]`);
        if (decimal) return each("&", (v) => `!= ${v}`);
        return `${c.field} != (${list})`;
      case "exactly":
        return `${c.field} = {${list}}`;
      case "between":
        return `${c.field} >= ${vals[0]} & ${c.field} < ${vals[1] ?? vals[0]}`;
      case "eq":
        return `${c.field} = ${f?.name === "checksum" ? `(${vals[0]})` : vals[0]}`;
      case "ne":
        return `${c.field} != ${f?.name === "checksum" ? `(${vals[0]})` : vals[0]}`;
      case "gt":
        return `${c.field} > ${vals[0]}`;
      case "gte":
        return `${c.field} >= ${vals[0]}`;
      case "lt":
        return `${c.field} < ${vals[0]}`;
      case "lte":
        return `${c.field} <= ${vals[0]}`;
      default:
        return c.op satisfies never;
    }
  });
  if (s.search) parts.push(`search ${q(s.search)};`);
  if (w.length) parts.push(`where ${w.join(" & ")};`);
  const sort = sortOf(s);
  if (sort) parts.push(`sort ${sort.field} ${sort.dir};`);
  if (s.returns !== "count") {
    parts.push(`limit ${s.returns === "first" ? 1 : s.limit};`);
    if (s.offset) parts.push(`offset ${s.offset};`);
  }
  return parts.join("\n");
}

export function curlCode(s: QueryState, body: string) {
  const path = s.returns === "count" ? `${s.endpoint}/count` : s.endpoint;
  return [
    `curl https://api.igdb.com/v4/${path} \\`,
    `  -H "Client-ID: $TWITCH_CLIENT_ID" \\`,
    `  -H "Authorization: Bearer $IGDB_TOKEN" \\`,
    `  -d '${body.replace(/\n/g, " ").replace(/'/g, "'\\''")}'`,
  ].join("\n");
}

export function fetchCode(s: QueryState, body: string) {
  const path = s.returns === "count" ? `${s.endpoint}/count` : s.endpoint;
  return [
    `const res = await fetch("https://api.igdb.com/v4/${path}", {`,
    `  method: "POST",`,
    `  headers: {`,
    `    "Client-ID": process.env.TWITCH_CLIENT_ID ?? "",`,
    `    Authorization: \`Bearer \${process.env.IGDB_TOKEN}\`,`,
    `  },`,
    `  body: ${JSON.stringify(body.replace(/\n/g, " "))},`,
    `});`,
    `const data = await res.json();`,
  ].join("\n");
}

/**
 * The requests a run really sent, written for a code tab: one block each, in
 * order, so a call that took two requests shows both, not a one-request
 * stand-in with another meaning.
 */
export function sentCode(
  tab: "apicalypse" | "curl" | "fetch",
  sent: { path: string; body: string; data?: unknown }[],
) {
  const idsOf = (d: unknown) =>
    Array.isArray(d) ? d.map((r) => (r as { id?: number }).id).filter((n) => typeof n === "number") : [];
  return sent
    .map((r, i) => {
      const head = `${tab === "curl" ? "#" : "//"} ${i + 1}. POST /${r.path}`;
      const s = {
        endpoint: r.path.replace(/\/count$/, ""),
        returns: r.path.endsWith("/count") ? "count" : "list",
      };
      const body = r.body.replace(/; /g, ";\n");
      if (tab === "apicalypse") return `${head}\n${body || EMPTY_BODY}`;
      if (tab === "curl") return `${head}\n${curlCode(s as QueryState, body)}`;
      let code = fetchCode(s as QueryState, body).replace(/\b(res|data)\b/g, `$1${i + 1}`);
      // A list of ids that an earlier answer gave is read from that answer,
      // so the code still works for another name than the one tried.
      const flat = r.body.replace(/\n/g, " ");
      const fed = flat.replace(/\(([\d,]+)\)/g, (all, list: string) => {
        const want = list.split(",").map(Number).sort().join(",");
        const j = sent.slice(0, i).findIndex((e) => idsOf(e.data).sort().join(",") === want);
        return j < 0 ? all : `(\${data${j + 1}.map((r) => r.id).join(",")})`;
      });
      if (fed !== flat) code = code.replace(/ {2}body: ".*",/, `  body: \`${fed.replace(/`/g, "\\`")}\`,`);
      return `${head}\n${code}`;
    })
    .join("\n\n");
}

/** What the Apicalypse tab says for a request sent with no body. */
export const EMPTY_BODY = "// No body: IGDB counts every row.";

/** A small highlighter for TypeScript, shell and Apicalypse, enough for the code panel. */
export function highlight(code: string) {
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const re =
    /((?<!:)\/\/[^\n]*)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|(?<![.\w])(const|await|new|import|from|return|async|function|fields|where|sort|limit|offset|curl)(?![\w(])|\b(\d+(?:\.\d+)?)\b|([A-Za-z_$][\w$]*)(?=\()|([{}()[\];,.=>&|!~*:<-])/g;
  let out = "";
  let last = 0;
  for (const m of code.matchAll(re)) {
    out += esc(code.slice(last, m.index));
    const [t, note, str, kw, n, fn] = m;
    const cls = note ? "t-c" : str ? "t-s" : kw ? "t-k" : n ? "t-n" : fn ? "t-f" : "t-p";
    out += `<span class="${cls}">${esc(t)}</span>`;
    last = (m.index ?? 0) + t.length;
  }
  return out + esc(code.slice(last));
}

/** One row's name from its endpoint: game_statuses, game status; species, species. */
export function singular(endpoint: string) {
  if (/(ies)$/.test(endpoint)) return endpoint.replace(/ies$/, "y");
  if (/(statuses|aliases)$/.test(endpoint)) return endpoint.replace(/es$/, "");
  if (/(species|series)$/.test(endpoint)) return endpoint;
  return endpoint.replace(/s$/, "");
}
/** A field as an app writes it: game.first_release_date, or row.date where the table's name is long. */
export const inCode = (endpoint: string | undefined, field: string) =>
  `${endpoint && !endpoint.includes("_") ? singular(endpoint) : "row"}.${field}`;
/** "a" or "an" before a word. */
export const article = (w: string) => (/^[aeiou]/i.test(w) ? "an" : "a");
