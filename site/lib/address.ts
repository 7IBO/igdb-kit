// What an address asks of a reference page, and the address of what the page
// shows. A query is in ?q=, reduced to what it changes, so that it can be
// shared, kept in a ticket or found again after a reload. On the page of an
// enum the value the query filters on is an anchor, /reference/genres#Shooter:
// short, and the same one the search and the guides link to.

import { filled } from "./ops";
import { type Cond, checkState, nextId, type Op, type QueryState } from "./query";

/** A value of an enum. */
export type Value = {
  /** As igdb-kit writes it: PlayStation5. */
  key: string;
  id: number;
  /** As a reader says it: PlayStation 5. */
  label: string;
  /** Its short name: PS5. */
  abbreviation?: string;
  /** Who gives this age rating: PEGI. */
  by?: string;
};
/** The rows that hold a value of an enum, and the field that says it. */
export type Use = {
  /** The table of its query, one of the page's. */
  endpoint: string;
  field: string;
  op: Op;
  /** The values only this table has: a main cover is no artwork. */
  only?: number[];
};
export type EnumUse = {
  values: Value[];
  uses: Use[];
};

/** The part of a page an address names. A "%" typed by hand is no code, and names none. */
export function anchorOf({ hash }: { hash: string }): string {
  try {
    return decodeURIComponent(hash.slice(1));
  } catch {
    return "";
  }
}
/** The value an address names by its anchor. */
export const valueAt = (url: URL, of: EnumUse) => of.values.find((v) => v.key === anchorOf(url))?.id;
const rowsFor = (of: EnumUse, id: number) =>
  of.uses.find((u) => u.only?.includes(id)) ?? of.uses.find((u) => !u.only) ?? of.uses[0];
/** The conditions without the numbers the form keeps them by, nor those still being filled in. */
const bare = (where: Cond[]) =>
  where.filter((c) => c.field && filled(c)).map(({ field, op, values }) => ({ field, op, values }));

/** The values of the enum a query asks for: the rows its list marks. */
export function askedFor(s: QueryState, of: EnumUse | undefined): number[] {
  const field = of?.uses.find((u) => u.endpoint === s.endpoint)?.field;
  return field ? s.where.filter((c) => c.field === field).flatMap((c) => c.values.map(Number)) : [];
}

/** The query for the rows that hold this value: the one on screen, when it is on the same table. */
export function askFor(id: number, s: QueryState, openings: QueryState[], of: EnumUse): QueryState {
  const use = rowsFor(of, id);
  const from = s.endpoint === use?.endpoint ? s : openings.find((o) => o.endpoint === use?.endpoint);
  if (!use || !from) return s;
  const at = from.where.findIndex((c) => c.field === use.field);
  const number = from.where[at]?.id ?? nextId(from.where);
  const cond: Cond = { id: number, field: use.field, op: use.op, values: [String(id)] };
  const where = at < 0 ? [cond, ...from.where] : from.where.map((c, i) => (i === at ? cond : c));
  return { ...from, where, offset: 0 };
}

/** The one value a query filters on, when it is all it filters on: what an anchor can say. */
function onlyValue(s: QueryState, of: EnumUse): number | undefined {
  const use = of.uses.find((u) => u.endpoint === s.endpoint);
  const [c, more] = s.where;
  return use && c && !more && c.field === use.field && c.op === use.op && c.values.length === 1
    ? Number(c.values[0])
    : undefined;
}

export type Asked = {
  s: QueryState;
  /** Whether the address held a query, and it was read. */
  linked: boolean;
  /** Whether it held one that could not be read: cut short, or changed by hand. */
  refused: boolean;
};

/**
 * What an address asks for. A page opens on the first of its queries; the
 * last one is its own table's, which a ?q= that names no table is about.
 */
export function asked(url: URL, openings: [QueryState, ...QueryState[]], of?: EnumUse): Asked {
  const id = of && valueAt(url, of);
  const [first] = openings;
  const plain = of && id !== undefined ? askFor(id, first, openings, of) : first;
  const text = url.searchParams.get("q");
  if (!text) return { s: plain, linked: false, refused: false };
  let got: unknown;
  try {
    got = JSON.parse(text);
  } catch {}
  // A number or a list reads as JSON and holds no query either.
  if (got && typeof got === "object" && !Array.isArray(got)) {
    const said = got as Partial<QueryState>;
    const endpoint = said.endpoint ?? openings.at(-1)?.endpoint;
    const base = [plain, ...openings].find((o) => o.endpoint === endpoint);
    const s = base && checkState({ ...base, ...said, endpoint });
    if (s) return { s, linked: true, refused: false };
  }
  return { s: plain, linked: false, refused: true };
}

/** The address of a query on its page: bare for the one it opens on. */
export function addressOf(url: URL, s: QueryState, openings: [QueryState, ...QueryState[]], of?: EnumUse) {
  const to = new URL(url);
  to.searchParams.delete("q");
  const value = of && onlyValue(s, of);
  if (of && value !== undefined) {
    // The value the page opens on needs no anchor, and keeps the one it came with.
    if (onlyValue(asked(to, openings, of).s, of) !== value)
      to.hash = of.values.find((v) => v.id === value)?.key ?? "";
  } else if (of && valueAt(to, of) !== undefined && s.endpoint !== openings.at(-1)?.endpoint) {
    to.hash = "";
  }
  const plain = asked(to, openings, of).s;
  const base = [plain, ...openings].find((o) => o.endpoint === s.endpoint) ?? s;
  const diff: Record<string, unknown> = {};
  for (const k of Object.keys(s) as (keyof QueryState)[]) {
    const [now, was] = k === "where" ? [bare(s.where), bare(base.where)] : [s[k], base[k]];
    if ((now || was) && JSON.stringify(now) !== JSON.stringify(was)) diff[k] = now ?? "";
  }
  if (openings.length > 1 && (s.endpoint !== plain.endpoint || Object.keys(diff).length))
    diff.endpoint = s.endpoint;
  if (Object.keys(diff).length) to.searchParams.set("q", JSON.stringify(diff));
  return to.href;
}
