// What a store's title asks IGDB for, and how well a name answers it: used by `games.match()`.
import { clean, digitsOf, LONGEST, plain, titleKey } from "../core/titles";
import { anyAccentInOrder, inOrder, numeralOf, otherScript, wordsOf } from "./search-words";
import { withoutStoreEdition, withoutStoreLabels, withoutStorePrefix, withPlainBrands } from "./store-labels";
import { literal } from "./where";

/** A way to read a store's title, with what a name equal to it is worth. */
export interface Reading {
  title: string;
  key: string;
  parts: readonly string[];
  worth: number;
}

/** Between the parts of a name: "Demetrios: The Big Cynical Adventure". */
const PARTS = /\s*:\s*|\s+[-–—|/]\s+/;

const plainKey = (text: string) => withPlainBrands(titleKey(text));
/** The form names are compared in. One without a letter or a digit is its own: "!!!". */
const keyOf = (name: string) => plainKey(name) || name.trim();
const partsOf = (name: string) => name.split(PARTS).map(plainKey);

/** The title, then without what a store adds to it, then each of its names, the best first. */
export function readingsOf(title: string): Reading[] {
  const readings = new Map<string, Reading>();
  const add = (text: string, worth: number) => {
    const key = keyOf(text);
    if (key !== "" && !readings.has(key))
      readings.set(key, { title: text, key, parts: partsOf(text), worth });
  };
  const addAll = (text: string, worth: number) => {
    add(text, worth);
    add(withoutStorePrefix(withoutStoreLabels(text)), worth * 0.98);
    add(withoutStorePrefix(withoutStoreEdition(text)), worth * 0.95);
  };
  const whole = clean(title)
    .slice(0, LONGEST)
    .normalize("NFKC") // "Ⅻ" is "XII"
    .replace(/^(.+?), (The|An?)(?= *(?:$|[-–—:]))/, "$2 $1"); // "Ball, The"
  addAll(whole, 1);
  for (const name of namesOf(whole)) addAll(name, 0.95);
  return [...readings.values()].sort((a, b) => b.worth - a.worth);
}

/** The names of a title that has two: "Resident Evil 5 / Biohazard 5", "The Closing Shift | 閉店事件". */
function namesOf(title: string): string[] {
  const pieces = title.split(/\s+[-–—|/]\s+/);
  const latin = pieces.filter((piece) => !otherScript(piece));
  const twoScripts = latin.length > 0 && latin.length < pieces.length;
  const names = twoScripts
    ? [...pieces.filter((piece) => otherScript(piece)), latin.join(" - ")]
    : title.split(/\s+\/\s+/);
  return names.length > 1 ? names : [];
}

/** Between two words written as one: "BraveDungeon", "Far Cry3". */
const JOINTS = /(?<=\p{Ll})(?=\p{Lu})|(?<=\p{L})(?=\p{N})|(?<=\p{N})(?=\p{L})/gu;
/** The words of a title, those written as one apart. */
export const titleWords = (title: string) => wordsOf(title.replace(JOINTS, " "));

/** The filter for the games named so, or named as the start or the end of the title: "It Takes Two" for "It Takes Two - Digital Version". */
export function gamesNamed(readings: readonly Reading[]): string {
  const slugs = slugsOf(readings[0]?.title ?? "");
  return [
    ...(slugs.length > 0 ? [`slug = (${slugs.map(literal).join(",")})`] : []),
    ...patternsOf(readings, inOrder),
  ].join(" | ");
}

/** The filter for the alternative names that say the same. */
export const titlesNamed = (readings: readonly Reading[]) => patternsOf(readings, inOrder).join(" | ");

/** The same for localized titles, whatever their accents: "Pokemon Ecarlate" is "Pokémon Écarlate". */
export const localizedNamed = (readings: readonly Reading[]) =>
  patternsOf(readings, anyAccentInOrder).join(" | ");

function patternsOf(readings: readonly Reading[], pattern: (words: readonly string[]) => string): string[] {
  const patterns = new Set<string>();
  for (const { title } of readings) {
    const words = titleWords(title);
    // Words this short would match thousands of names: "c%a%t%s".
    const long = words.some((word) => word.length > 2);
    if (long) for (const spelled of spellings(words)) patterns.add(pattern(spelled));
    // A pattern ends on a word: it does not find "Overcooked!".
    if (!long || !/^[\p{L}\p{N}](?:.*[\p{L}\p{N}])?$/u.test(title)) patterns.add(title);
  }
  return [...patterns].map((text) => `name ~ ${literal(text)}`);
}

/** The words as typed, with "GOTY" in full, and with their numbers as digits, then as numerals. */
function spellings(words: readonly string[]): string[][] {
  const full = words.flatMap((word) => (word === "goty" ? ["game", "of", "the", "year"] : [word]));
  const all = [
    [...words],
    full,
    full.map((word) => digitsOf(word) ?? word),
    full.map((word) => numeralOf(word) ?? word),
  ];
  return [...new Map(all.map((some) => [some.join(" "), some])).values()];
}

/** Words of the longest start or end of a title that is looked for. */
const LONGEST_PIECE = 10;
/** Letters of all the addresses asked for: a proxy takes 16,384 in all. One title in 400 has more, and loses its last pieces. */
const SLUG_LETTERS = 4000;

/**
 * IGDB's address of a game holds its name: "it-takes-two". Those of the title, and of each of its
 * starts and ends: IGDB finds eighty addresses as fast as one.
 */
function slugsOf(title: string): string[] {
  const slugs = new Set<string>();
  let letters = 0;
  const add = (words: readonly string[]) => {
    const slug = words.join("-");
    if (slug === "" || slugs.has(slug) || letters + slug.length > SLUG_LETTERS) return;
    slugs.add(slug);
    letters += slug.length;
  };
  const wholes = [title, title.replace(JOINTS, " ")].flatMap((text) =>
    ["", " "].flatMap((apostrophe) =>
      [" and ", " "].flatMap((and) => {
        const words = plain(text)
          .replace(/['’`´]/g, apostrophe)
          .replace(/&/g, and)
          .split(/[^a-z0-9]+/);
        return spellings(words.filter((word) => word !== ""));
      }),
    ),
  );
  for (const whole of wholes) add(whole);
  for (const whole of wholes)
    for (let n = Math.min(whole.length, LONGEST_PIECE); n > 0; n--) {
      add(whole.slice(0, n));
      add(whole.slice(-n));
    }
  return [...slugs];
}

/** What a name is worth for the title: from 0.9 on it is the title, under it only looks like it. */
export function worthOf(readings: readonly Reading[], name: string): number {
  const compared = {
    key: keyOf(name),
    short: keyOf(withoutStorePrefix(name)),
    parts: partsOf(name),
  };
  return Math.max(0, ...readings.map((reading) => reading.worth * likeness(reading, compared)));
}

function likeness(
  title: Reading,
  { key, short, parts }: { key: string; short: string; parts: readonly string[] },
): number {
  if (same(title.key, key)) return 1;
  if (same(bare(title.key), bare(key)) || same(title.key, short)) return 0.98;
  // "LISA" for "Lisa: The Painful".
  if (partsThatSay(title.key, parts)) return 0.8;
  const said = partsThatSay(key, title.parts);
  if (said) {
    // "Goodbye Deponia" for "Deponia 3: Goodbye Deponia", not "Origins" for "Assassin's Creed: Origins".
    if (said.from > 0) return key.length / title.key.length > 0.4 ? 0.6 : 0.3;
    // "Tera" for "TERA - Action MMORPG". A DLC that IGDB lacks is not its game.
    const [rest = "", ...more] = title.parts.slice(said.to);
    return more.length === 0 && TAGLINE.test(rest) && !CONTENT.test(rest) ? 0.75 : 0.45;
  }
  let letters = 0.9 * dice(title.key, key);
  if (markersOf(title.key) !== markersOf(key)) letters *= 0.55;
  // "Legends" is not "Rayman Legends".
  if (key.length / title.key.length < 0.7 && ` ${title.key} `.includes(` ${key} `)) letters *= 0.7;
  return Math.max(letters, holding(title.key, key));
}

/** Equal but for their spaces: "Brave Dungeon" and "BraveDungeon". */
const same = (a: string, b: string) => a.replace(/ /g, "") === b.replace(/ /g, "");

/** Without what changes nothing: "The Wolf Among Us" is "Wolf Among Us", and "Tomb Raider 1" is "Tomb Raider". */
const bare = (key: string) =>
  key
    .replace(/\b(?:the|an?) (?=.)/g, "")
    .replace(/ (?:edition|version)$/, "")
    .replace(/ (?:video ?)?game$/, "")
    .replace(/ 1(?= |$)(?! (?:and )?\d)/g, "");

/** The parts of a name that say a text. */
function partsThatSay(text: string, parts: readonly string[]): { from: number; to: number } | undefined {
  const wanted = text.replace(/ /g, "");
  for (let from = 0; from < parts.length; from++) {
    let said = "";
    for (let to = from + 1; to <= parts.length && said.length < wanted.length; to++) {
      said += (parts[to - 1] as string).replace(/ /g, "");
      if (said === wanted) return { from, to };
    }
  }
  return undefined;
}

/** In what a store says of a game after its name, and seldom in the name of a DLC. */
const TAGLINE =
  /\b(?:games?|videogame|(?:mini)?series|\w*rpg|\w*sim|simulat(?:or|ion)|puzzles?|adventures?|platformer|shooter|rogueli[kt]e|tycoon|builder|clicker|survival|horror|novel|hidden object|match 3|(?:episode|part|chapter) 1|complete|single player)\b/;

/** What is sold for a game: "Dying Light: Survival Pack", "Elden Ring - Adventure Guide". */
const CONTENT =
  /\b(?:packs?|pass|bundle|set|kit|dlc|add ?ons?|expansion|upgrade|modes?|skins?|costumes?|outfits?|soundtrack|ost|guides?|art ?books?)\b/;

/** What makes another product of the same name: "Doom 3", "Metro: Last Light Redux", "Galaga Legions DX". */
const MARKERS =
  /\b(?:\d+|2d|3d|vr|hd|dx|ex|remaster(?:ed)?|remake|redux|classic|collection|trilogy|anthology|bundle|pack|pass|soundtrack|ost|demo|beta|alpha|plus|online|mobile)\b/g;
const markersOf = (key: string) => (bare(key).match(MARKERS) ?? []).sort().join(" ");

/**
 * What a name is worth that says the whole title with words of its own between: "Quake II Mission
 * Pack: Ground Zero" for "Quake II: Ground Zero".
 */
function holding(title: string, name: string): number {
  const share = title.length / name.length;
  const words = title.split(" ");
  const all = name.split(" ");
  if (share < 0.5 || words[0] !== all[0]) return 0;
  // "Metro: Last Light Redux" is not "Metro: Last Light".
  const longer = name.startsWith(`${title} `) && markersOf(title) === markersOf(name);
  if (words.at(-1) !== all.at(-1) && !longer) return 0;
  let found = 0;
  for (const word of all) if (word === words[found]) found++;
  return found === words.length ? 0.5 + 0.25 * share : 0;
}

/** Sørensen–Dice coefficient of the letter pairs, spaces left out. */
function dice(a: string, b: string): number {
  const x = pairsOf(a);
  const y = pairsOf(b);
  if (x.size + y.size === 0) return 0;
  let shared = 0;
  for (const [pair, count] of x.counts) shared += Math.min(count, y.counts.get(pair) ?? 0);
  return (2 * shared) / (x.size + y.size);
}

function pairsOf(text: string) {
  const compact = text.replace(/ /g, "");
  const counts = new Map<string, number>();
  for (let i = 0; i < compact.length - 1; i++) {
    const pair = compact.slice(i, i + 2);
    counts.set(pair, (counts.get(pair) ?? 0) + 1);
  }
  return { counts, size: Math.max(compact.length - 1, 0) };
}
