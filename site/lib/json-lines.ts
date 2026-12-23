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

/** Lines a list or an object may take in a large answer and stay open: about a screen. */
const SCREEN = 30;
/** Past this many lines a large answer folds every link, long or not. */
const MANY = 20_000;

/** The links of the rows that take more than `max` lines, at every depth, and the lines left. */
function foldOver(data: unknown, max: number) {
  const shut = new Set<string>();
  const { rows, at } = rowsOf(data);
  // From the inside out: a list is as long as what stays open in it.
  const walk = (v: object, path: string, inRow: boolean): number => {
    const list = Array.isArray(v);
    let lines = 2;
    for (const [k, x] of Object.entries(v)) {
      if (!isBox(x) || isShortList(x)) {
        lines++;
        continue;
      }
      const p = `${path}.${k}`;
      const n = walk(x, p, true);
      // The members of a list stay open: opening the list is asking for them.
      const fold = inRow && !list && n > max && sizeOf(x) > 0;
      if (fold) shut.add(p);
      lines += fold ? 1 : n;
    }
    return lines;
  };
  const lines = isBox(rows) ? walk(rows, at, !Array.isArray(rows)) : 1;
  return { shut, lines };
}

/**
 * What a large answer opens with folded: the lists and objects of a row
 * that would fill a screen on their own. A cover stays open, a game's 279
 * keywords are one line until they are asked for. Until 23/12 every link
 * was folded past 1,500 lines, and an answer opened on nothing but folds.
 */
export function foldLarge(data: unknown): Set<string> {
  if (!isLarge(data)) return new Set();
  const { shut, lines } = foldOver(data, SCREEN);
  return lines > MANY ? foldOver(data, 0).shut : shut;
}

const idsOf = (data: unknown) => {
  const { rows } = rowsOf(data);
  return (Array.isArray(rows) ? rows : [rows]).map((r) => (isBox(r) ? (r as { id?: unknown }).id : r));
};
/** Whether two answers hold the same rows: a field was added, or the view changed. */
export function sameRows(a: unknown, b: unknown) {
  if (!isBox(a) || !isBox(b)) return false;
  const [x, y] = [idsOf(a), idsOf(b)];
  return x.length === y.length && x.every((id, i) => id !== undefined && id === y[i]);
}

/**
 * The folds of an answer asked again with other fields: what was on screen
 * stays as the reader left it, and what is new opens as `foldLarge` says.
 */
export function keepFolds(before: unknown, shut: ReadonlySet<string>, after: unknown): Set<string> {
  const fresh = foldLarge(after);
  const next = new Set<string>();
  const [old, now] = [rowsOf(before), rowsOf(after)];
  const walk = (was: unknown, v: object, from: string, to: string) => {
    for (const [k, x] of Object.entries(v)) {
      if (!isBox(x) || isShortList(x)) continue;
      const w = isBox(was) ? (was as Record<string, unknown>)[k] : undefined;
      const known = isBox(w) && !isShortList(w) && sizeOf(w) > 0;
      if (known ? shut.has(`${from}.${k}`) : fresh.has(`${to}.${k}`)) next.add(`${to}.${k}`);
      walk(w, x, `${from}.${k}`, `${to}.${k}`);
    }
  };
  if (isBox(now.rows)) walk(old.rows, now.rows, old.at, now.at);
  return next;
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

/** The object a value sits in, to read what goes with it: an image's width beside its id. */
export const beside = (data: unknown, path: string): unknown =>
  path
    .split(".")
    .slice(1, -1)
    .reduce<unknown>((v, k) => (isBox(v) ? (v as Record<string, unknown>)[k] : undefined), data);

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
