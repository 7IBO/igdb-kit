// The names of rows, asked of the docs server (app/api/names) and kept for
// the page: an id already named is never asked again.
import { readCreds } from "./creds";
import { fold } from "./fold";
import type { Size } from "./images";

/** `size`, its width and height, comes with the rows of an image table; `slug` where names are found by it too. */
export type Named = { id: number; name: string; slug?: string; size?: Size };

/** Names sent for a text, the closest first. */
export const MOST_NAMES = 30;

/** Letters before IGDB is asked: two are in half the names. */
export const ENOUGH = 3;

/** The tables igdb-kit's own search reads: it knows a game's other names, and how known each row is. */
export const SEARCHED = new Map<string, "game" | "collection">([
  ["games", "game"],
  ["collections", "collection"],
]);

/** What an address says of a sign, when it says it: canal-plus, fast-and-furious. */
const SIGN = "(?:and|at|dot|equals|number|percent|plus|slash|star)";
/** Letters with no accent to take off, as an address has them. */
const PLAIN: Record<string, string> = { ł: "l", ø: "o", đ: "d", ı: "i", ß: "ss", æ: "ae" };

/**
 * The text as the address of a row can hold it, for IGDB to look for: "pokemon"
 * is in that of Pokémon, not in its name. An address has no accent. A sign is a
 * word there or nothing, canal-plus, dungeons-dragons, and an apostrophe parts
 * its word or not, baldur-s-gate, assassins-creed. So a "%", anything or nothing
 * for IGDB, stands for each, and where a reader may have left an apostrophe out.
 */
export function inSlugs(text: string): string | undefined {
  const t = fold(text.replace(/[™®©]/g, "").replace(/[’‘`´]/g, "'"))
    .replace(/[łøđıßæ]/g, (letter) => PLAIN[letter] ?? letter)
    .replace(/(?<=\S )and(?= |$)/g, "&")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")
    // Not in the last word: "gas" would be in mega-soccer.
    .replace(/(?<=\w{3})s(?= )|(?<=\w\wn)t(?= )/g, "'$&");
  // A letter an address has not: without it, the rest would be in too many.
  if (/[^a-z0-9]/.test(t.replace(/[^\p{L}\p{N}]/gu, ""))) return undefined;
  // The word of a sign, alone, is in the address of every "Inc.".
  if (new RegExp(`^${SIGN}$`).test(t)) return undefined;
  const slug = t.replace(/[^a-z0-9]+/g, (between) =>
    /^[ -]+$/.test(between) ? "-" : between.includes(" ") ? "-%" : "%",
  );
  // IGDB looks up three letters in a row. Without them it reads the whole table.
  return /[a-z0-9]{3}/.test(slug) ? slug : undefined;
}

/** 2 for a name exactly as typed, but for its capitals, 1 when an accent parts them, else 0. */
const asTyped = (name: string, text: string) =>
  name.toLowerCase() === text.trim().toLowerCase() ? 2 : fold(name) === fold(text) ? 1 : 0;

const NOWHERE = 4;
/**
 * How close a row is: its name as typed, then the start of its name, the start
 * of a word, inside one. Its address is read the same, half a place after.
 */
function placeOf(text: string) {
  const w = fold(text);
  const slug = inSlugs(text)?.replaceAll("-%", `-(?:${SIGN}-)*`).replaceAll("%", `(?:-(?:${SIGN}-)*)?`);
  // A second row of one name has a number after its address: eidos-montreal--1.
  const places = slug
    ? [`^${slug}(?:--\\d+)?$`, `^${slug}`, `-${slug}`, slug].map((place) => new RegExp(place))
    : [];
  return (row: Named) => {
    const n = fold(row.name);
    const start = n.startsWith(w) ? 1 : n.includes(` ${w}`) ? 2 : n.includes(w) ? 3 : NOWHERE;
    const inName = -asTyped(row.name, text) || start;
    const inSlug = places.findIndex((place) => place.test(row.slug ?? ""));
    return inSlug < 0 ? inName : Math.min(inName, inSlug + 0.5);
  };
}

/** The rows whose name or address holds a text, the closest first; those as close stay in their order. */
export function closest(rows: Named[], text: string): Named[] {
  const place = placeOf(text);
  return rows
    .map((r, i) => ({ r, i, n: place(r) }))
    .filter((x) => x.n < NOWHERE)
    .sort((a, b) => a.n - b.n || a.i - b.i)
    .map((x) => x.r);
}

/** The rows of a search in its order, but for the name as typed: a better known one can come before it there. */
export const typedFirst = (rows: Named[], text: string): Named[] =>
  [...rows].sort((a, b) => asTyped(b.name, text) - asTyped(a.name, text));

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
 * is read in the 4 franchises of "mario". A search gives the best rows, never all.
 */
export function within(
  endpoint: string,
  text: string,
  answers: ReadonlyMap<string, Named[]>,
): Named[] | undefined {
  if (SEARCHED.has(endpoint)) return undefined;
  const slug = inSlugs(text);
  for (let n = text.length - 1; n > 0; n--) {
    const start = text.slice(0, n);
    const rows = answers.get(`${endpoint}:${start}`);
    if (!rows || rows.length >= MOST_NAMES) continue;
    // "assassins c" is assassin-s-c too, which "assassins" did not ask for.
    const asked = inSlugs(start);
    if (!slug || (asked && slug.startsWith(asked))) return closest(rows, text);
  }
  return undefined;
}

/** The names that answer a text, the closest first. */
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
