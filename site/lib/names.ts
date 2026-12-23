// The names of rows, asked of the docs server (app/api/names) and kept for
// the page: an id already named is never asked again.
import { readCreds } from "./creds";
import type { Size } from "./images";

/** `size` comes with the rows of an image table: its width and height. */
export type Named = { id: number; name: string; size?: Size };

/** Names sent for a text, the closest first. */
export const MOST_NAMES = 30;

/** Names that hold a text, the closest first: the exact one, those that start with it, a word that does. */
export function closest(rows: Named[], text: string): Named[] {
  const w = text.trim().toLowerCase();
  const rank = (n: string) => (n === w ? 0 : n.startsWith(w) ? 1 : n.includes(` ${w}`) ? 2 : 3);
  return rows
    .map((r, i) => ({ r, i, n: rank(r.name.toLowerCase()) }))
    .sort((a, b) => a.n - b.n || a.i - b.i)
    .map((x) => x.r);
}

const KEPT = 2000;
const known = new Map<string, string | null>();
const sizes = new Map<string, Size>();
/** The width and height of an image named here, by its image_id. */
export const sizeNamed = (image: string | null | undefined) => sizes.get(image ?? "");
const keep = (key: string, name: string | null) => {
  if (known.size >= KEPT) known.delete(known.keys().next().value as string);
  known.set(key, name);
};

async function ask(params: Record<string, string>): Promise<Named[]> {
  const creds = readCreds();
  const res = await fetch(`/api/names?${new URLSearchParams(params)}`, {
    headers: creds ? { "x-igdb-client-id": creds.id, "x-igdb-client-secret": creds.secret } : {},
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`names: ${res.status}`);
  return (await res.json()) as Named[];
}

/**
 * What these rows are called: "" for one with no name, null for one that is
 * gone. IGDB deletes a row and leaves its id in the lists that held it: 169
 * of 500 external_games of the best known games (23/12).
 */
export async function rowNames(
  endpoint: string,
  field: string,
  ids: number[],
): Promise<Map<number, string | null>> {
  const key = (id: number) => `${endpoint}.${field}:${id}`;
  // In order, so that the same rows are the same address, and one stored answer.
  const missing = ids.filter((id) => !known.has(key(id))).sort((a, b) => a - b);
  if (missing.length) {
    const rows = await ask({ endpoint, field, ids: missing.join(",") });
    for (const id of missing) keep(key(id), rows.find((r) => r.id === id)?.name ?? null);
    if (sizes.size > KEPT) sizes.clear();
    for (const r of rows) if (r.size) sizes.set(r.name, r.size);
  }
  return new Map(ids.map((id) => [id, known.get(key(id)) ?? null]));
}

const typed = new Map<string, Named[]>();
/**
 * The names a longer text keeps of an answer that held them all: "mario k"
 * is read in the 4 franchises of "mario". A games answer leaves the unrated
 * ones out, so it never holds them all.
 */
export function within(
  endpoint: string,
  text: string,
  answers: ReadonlyMap<string, Named[]>,
): Named[] | undefined {
  if (endpoint === "games") return undefined;
  for (let n = text.length - 1; n > 0; n--) {
    const rows = answers.get(`${endpoint}:${text.slice(0, n)}`);
    if (rows && rows.length < MOST_NAMES)
      return closest(
        rows.filter((r) => r.name.toLowerCase().includes(text)),
        text,
      );
  }
  return undefined;
}

/** The rows whose name holds a text, the closest first. */
export async function namesLike(endpoint: string, text: string): Promise<Named[]> {
  const w = text.trim().toLowerCase();
  const key = `${endpoint}:${w}`;
  let rows = typed.get(key) ?? within(endpoint, w, typed);
  if (!rows) {
    rows = await ask({ endpoint, like: w });
    if (typed.size >= 100) typed.delete(typed.keys().next().value as string);
    typed.set(key, rows);
  }
  return rows;
}
