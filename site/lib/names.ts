// The names of rows, asked of the docs server (app/api/names) and kept for
// the page: an id already named is never asked again.
import { readCreds } from "./creds";
import { fold } from "./fold";
import type { Size } from "./images";

/** `size` comes with the rows of an image table: its width and height. `slug` with the names of a text. */
export type Named = { id: number; name: string; slug?: string; size?: Size };

/** Names sent for a text, the closest first. */
export const MOST_NAMES = 30;

/** Letters before IGDB is asked: two are in half the names. */
export const ENOUGH = 3;

/**
 * The text as IGDB's address of a row holds it, with no accent nor
 * punctuation: "pokemon" is in that of Pokémon, not in its name. IGDB writes
 * an apostrophe or an "&" in two ways, assassins-creed or assassin-s-creed,
 * and a reader may leave them out: "baldurs gate" is also baldur-s-gate.
 */
export function inSlugs(text: string): string[] {
  const t = fold(text).replace(/[’`´]/g, "'");
  // Letters an address has not: without them, the rest would be in too many.
  if (/[^ -~]/.test(t)) return [];
  const all = [" and ", " "].flatMap((and) => {
    const words = (apostrophe: string) =>
      t
        .replaceAll("&", and)
        .replaceAll("'", apostrophe)
        .split(/[^a-z0-9]+/)
        .filter(Boolean);
    const typed = words("");
    // Not the last word: "gas" would be in mega-soccer.
    const parted = typed.map((w, i) => (i < typed.length - 1 ? w.replace(/(?<=..)s$|(?<=n)t$/, "-$&") : w));
    return [typed, words(" "), parted].map((all) => all.join("-"));
  });
  return [...new Set(all)].filter((slug) => slug.replaceAll("-", "").length >= ENOUGH);
}

const NOWHERE = 4;
/** Where a row's name holds the text: all of it, then its start, the start of a word, inside one. */
function placeOf(text: string) {
  const w = text.trim().toLowerCase();
  const slugs = inSlugs(w);
  const at = (n: string, part: string, gap: string) =>
    n === part ? 0 : n.startsWith(part) ? 1 : n.includes(gap + part) ? 2 : n.includes(part) ? 3 : NOWHERE;
  return (r: Named) =>
    Math.min(at(r.name.toLowerCase(), w, " "), ...slugs.map((slug) => at(r.slug ?? "", slug, "-")));
}

/** Names that hold a text, the closest first: the exact one, those that start with it, a word that does. */
export function closest(rows: Named[], text: string): Named[] {
  const place = placeOf(text);
  return rows
    .map((r, i) => ({ r, i, n: place(r) }))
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
 * of 500 external_games of the best known games.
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
  const slugs = inSlugs(text);
  const place = placeOf(text);
  for (let n = text.length - 1; n > 0; n--) {
    const start = text.slice(0, n);
    const rows = answers.get(`${endpoint}:${start}`);
    if (!rows || rows.length >= MOST_NAMES) continue;
    // "assassins c" is assassin-s-c too, which "assassins" did not ask for.
    const asked = inSlugs(start);
    if (slugs.every((slug) => asked.some((part) => slug.includes(part))))
      return closest(
        rows.filter((r) => place(r) < NOWHERE),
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
