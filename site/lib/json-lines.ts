// The lines of an answer drawn as JSON, as plain data: which ones there are
// once some parts are folded, where a text stands in them, and what is
// folded to start with. The view draws only the lines on screen
// (components/client/json.tsx), so an answer of 100,000 lines costs what
// one of 100 does.

/** The names of a table's fields, to know what table a linked field opens. */
export type TableOf = (endpoint: string | undefined, field: string) => string | undefined;

export type JsonLine = {
  /** "$.0.cover.id": where the value stands in the answer. */
  path: string;
  kind: "open" | "shut" | "empty" | "close" | "value" | "list";
  key: string | null;
  value: unknown;
  depth: number;
  last: boolean;
  /** The table the key belongs to. */
  endpoint: string | undefined;
  /** The field a value is read as: its own key, or the list's for a member of one. */
  field: { key: string; endpoint: string | undefined } | null;
};

/** Over this many lines an answer opens with what its rows link to folded. */
export const LARGE = 1500;

const isBox = (v: unknown): v is object => typeof v === "object" && v !== null;
export const sizeOf = (v: object) => (Array.isArray(v) ? v.length : Object.keys(v).length);

/** A short list of numbers, ids nearly always, reads on one line: [6, 48, 167]. */
export const isShortList = (v: unknown): v is number[] =>
  Array.isArray(v) &&
  v.length > 0 &&
  v.length <= 20 &&
  v.every((x) => typeof x === "number") &&
  v.join(", ").length <= 40;

/** True when the answer has more lines than `LARGE`; stops counting there. */
function isLarge(data: unknown) {
  let lines = 0;
  const count = (v: unknown) => {
    if (++lines > LARGE || !isBox(v) || isShortList(v)) return;
    for (const x of Object.values(v)) {
      if (lines > LARGE) return;
      count(x);
    }
  };
  count(data);
  return lines > LARGE;
}

/** The rows of an answer and their path: the answer itself, or withCount()'s `data`. */
function rowsOf(data: unknown): { rows: unknown; at: string } {
  const inner = isBox(data) && !Array.isArray(data) ? (data as { data?: unknown }).data : undefined;
  return Array.isArray(inner) ? { rows: inner, at: "$.data" } : { rows: data, at: "$" };
}

/**
 * What a large answer opens with folded: every list and object a row links
 * to, at every depth. Opening one then shows its own fields and no more:
 * a game engine's companies hold every game each one made, 50,000 lines
 * behind one fold, and drawing them at once froze the page.
 */
export function foldLarge(data: unknown): Set<string> {
  const shut = new Set<string>();
  if (!isLarge(data)) return shut;
  const { rows, at } = rowsOf(data);
  const walk = (v: object, path: string, inRow: boolean) => {
    const list = Array.isArray(v);
    for (const [k, x] of Object.entries(v)) {
      if (!isBox(x) || isShortList(x)) continue;
      const p = `${path}.${k}`;
      // The members of a list stay open: opening the list is asking for them.
      if (inRow && !list && sizeOf(x)) shut.add(p);
      walk(x, p, true);
    }
  };
  if (!isBox(rows)) return shut;
  if (Array.isArray(rows)) {
    rows.forEach((r, i) => {
      if (isBox(r)) walk(r, `${at}.${i}`, true);
    });
  } else walk(rows, at, true);
  return shut;
}

/** Every row on one line, for Collapse all; one opened again shows as `foldLarge` leaves it. */
export function foldRows(data: unknown): Set<string> {
  const shut = foldLarge(data);
  const { rows, at } = rowsOf(data);
  if (isBox(rows))
    for (const [k, x] of Object.entries(rows)) if (isBox(x) && sizeOf(x)) shut.add(`${at}.${k}`);
  return shut;
}

/** The lines to draw, with what `shut` folds on one line. */
export function linesOf(
  data: unknown,
  shut: (path: string) => boolean,
  endpoint: string | undefined,
  tableOf: TableOf,
): JsonLine[] {
  const out: JsonLine[] = [];
  const walk = (
    value: unknown,
    path: string,
    key: string | null,
    ep: string | undefined,
    depth: number,
    last: boolean,
    owner: JsonLine["field"],
  ) => {
    const line = { path, key, value, depth, last, endpoint: ep };
    const field = key !== null ? { key, endpoint: ep } : owner;
    if (!isBox(value)) {
      out.push({ ...line, kind: "value", field });
      return;
    }
    if (isShortList(value)) {
      out.push({ ...line, kind: "list", field });
      return;
    }
    const entries = Object.entries(value);
    if (!entries.length || shut(path)) {
      out.push({ ...line, kind: entries.length ? "shut" : "empty", field });
      return;
    }
    out.push({ ...line, kind: "open", field });
    const list = Array.isArray(value);
    const childEp = (key !== null && tableOf(ep, key)) || ep;
    entries.forEach(([k, v], i) => {
      // The members of a list of ids are read as the list's field: each id
      // of "genres": [5, 12] opens its genre's name like a single one.
      walk(
        v,
        `${path}.${k}`,
        list ? null : k,
        childEp,
        depth + 1,
        i === entries.length - 1,
        list ? field : null,
      );
    });
    out.push({ ...line, kind: "close", field });
  };
  walk(data, "$", null, endpoint, 0, true, null);
  return out;
}

/** What `findIn` reads: each key and value of an answer with its path, once per answer. */
export type JsonIndex = { path: string; text: string }[];

export function indexOf(data: unknown): JsonIndex {
  const out: JsonIndex = [];
  const walk = (v: unknown, path: string, key: string | null) => {
    if (isBox(v)) {
      if (key !== null) out.push({ path, text: key.toLowerCase() });
      const list = Array.isArray(v);
      for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`, list ? null : k);
    } else out.push({ path, text: `${key ?? ""}\n${String(v)}`.toLowerCase() });
  };
  walk(data, "$", null);
  return out;
}

/**
 * Where a text stands in the answer: the path of each key or value that
 * holds it, folded or not, so the count is the answer's and not the
 * screen's.
 */
export function findIn(index: JsonIndex, text: string): string[] {
  const w = text.toLowerCase();
  return w ? index.filter((x) => x.text.includes(w)).map((x) => x.path) : [];
}

/** Every path above one, itself left out: "$.0.cover.id" is under $, $.0 and $.0.cover. */
export function above(path: string): string[] {
  const parts = path.split(".");
  return parts.slice(1).map((_, i) => parts.slice(0, i + 1).join("."));
}

/** The fields of a path in the answer: "$.data.0.cover.image_type" is cover.image_type of a row. */
export const fieldPath = (path: string) =>
  path
    .replace(/^\$(\.data(?=\.\d))?/, "")
    .split(".")
    .filter((p) => p && !/^\d+$/.test(p))
    .join(".");

/** The id of the row a path is in, to tell a link back to it: cover.game is the game itself. */
export function rowId(data: unknown, path: string): unknown {
  const { rows, at } = rowsOf(data);
  const row = Array.isArray(rows) ? rows[Number(path.slice(at.length + 1).split(".")[0])] : rows;
  return isBox(row) ? (row as { id?: unknown }).id : undefined;
}

/** The length in characters of the longest line, to keep the sideways scroll still while lines come and go. */
export function widest(lines: JsonLine[]): number {
  let max = 0;
  for (const l of lines) {
    const key = l.key === null ? 0 : l.key.length + 4;
    const value = l.kind === "value" ? String(l.value).length + 3 : l.kind === "list" ? 44 : 20;
    max = Math.max(max, l.depth * 2 + key + value);
  }
  return max;
}
