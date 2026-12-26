// "Did you mean": which names are a typing mistake away from what was written.
import { quoted } from "./util";

/** Letters of the longest text compared: no field, and hardly any name, is as long. */
export const COMPARED = 100;

/** Mistakes forgiven at most, however long the text. */
const MOST = 4;

/** Mistakes forgiven in a text: one in four letters, one in a short word, none in a letter alone. */
export function forgiven(text: string): number {
  const letters = [...text].length;
  return letters < 2 ? 0 : Math.min(MOST, Math.max(1, Math.floor(letters / 4)));
}

/**
 * How many letters to add, leave out, replace or swap with the next one to turn a text into the
 * other: 1 from "metroidd" to "metroid", or from "naem" to "name". `Infinity` above `most`.
 */
export function changes(from: string, to: string, most: number): number {
  const a = [...from];
  const b = [...to];
  if (Math.abs(a.length - b.length) > most || a.length > COMPARED || b.length > COMPARED)
    return Number.POSITIVE_INFINITY;
  let before: number[] = [];
  let last = b.map((_, j) => j).concat(b.length);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let least = Math.min(
        (last[j] as number) + 1,
        (row[j - 1] as number) + 1,
        (last[j - 1] as number) + (same ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        least = Math.min(least, (before[j - 2] as number) + 1);
      row.push(least);
    }
    if (Math.min(...row) > most) return Number.POSITIVE_INFINITY;
    before = last;
    last = row;
  }
  const total = last[b.length] as number;
  return total <= most ? total : Number.POSITIVE_INFINITY;
}

const SEPARATORS = /[^\p{L}\p{M}\p{N}]+/gu;
/** The words of a text between spaces, to find some of them in another text. */
const wordsIn = (text: string) => ` ${text.replace(SEPARATORS, " ").trim()} `;
const lettersIn = (text: string) => text.replace(SEPARATORS, "");

/**
 * How far each name is from what was typed, all in lower case:
 * - 0 when it holds it as words, or differs by a space or a sign ("gameboy", "assassins creed");
 * - a little more at the start of a word ("bandi" in "bandicoot");
 * - then the typing mistakes between the two, and half a one more for the start of a longer name:
 *   "bethseda" is 1.5 from "bethesda softworks";
 * - as far as a mistake inside a word, "sga" in "xsgames", so that "sega" comes before;
 * - last, a name that stands in the text: "nintendo co., ltd." holds "nintendo".
 *
 * `Infinity` when they have nothing to do with each other, and for a text longer than any name.
 */
export function distanceFrom(typed: string): (name: string) => number {
  if (typed.length > COMPARED) return () => Number.POSITIVE_INFINITY;
  const letters = lettersIn(typed);
  const words = wordsIn(typed);
  const most = forgiven(typed);
  const count = typed.split(" ").length;
  return (name) => {
    if (letters !== "" && letters === lettersIn(name)) return 0;
    const own = wordsIn(name);
    const held = name.includes(typed);
    if (held && own.includes(words.trimEnd())) return own.includes(words) ? 0 : 0.25;
    const start = name.split(" ").slice(0, count).join(" ");
    const near = Math.min(
      held ? 1.25 : Number.POSITIVE_INFINITY,
      changes(typed, name, most),
      changes(typed, start, most) + 0.5,
    );
    if (near !== Number.POSITIVE_INFINITY) return near;
    return own.length > 4 && words.includes(own) ? MOST + 1 : Number.POSITIVE_INFINITY;
  };
}

/** "firstReleaseDate" is written as `first_release_date`. */
const bare = (field: string) => field.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Fields that other APIs have, and what IGDB calls them. */
const ELSEWHERE = new Map([
  ["title", "name"],
  ["description", "summary"],
]);

/**
 * The field that one that does not exist was meant for: a typing mistake, other capitals, a part of
 * its name. A short word keeps its first letter: "name" is not "game".
 */
function fieldMeant(field: string, fields: readonly string[]): string | undefined {
  const typed = bare(field);
  const most = forgiven(typed);
  let near: string | undefined;
  let least = most + 1;
  for (const name of fields) {
    const count = typed.length > 4 || typed[0] === name[0] ? changes(typed, bare(name), most) : least;
    if (count < least) {
      least = count;
      near = name;
    }
  }
  near ??= fields.find((name) => name === ELSEWHERE.get(typed));
  if (typed.length > 2) near ??= fields.find((name) => bare(name).startsWith(typed));
  if (typed.length > 3) near ??= fields.find((name) => endings(name).some((end) => end.startsWith(typed)));
  return near;
}

/** `first_release_date` from each of its words on: "date" is one, and is not in `updated_at`. */
const endings = (field: string) => field.split("_").map((_, at, words) => words.slice(at).join(""));

/** `. Did you mean "a", "b" or "c"?`, to end a message with, or nothing without a name to suggest. */
export function didYouMean(names: readonly string[]): string {
  const quoted = names.map((name) => `"${name}"`);
  const last = quoted.pop();
  if (last === undefined) return "";
  return `. Did you mean ${quoted.length > 0 ? `${quoted.join(", ")} or ` : ""}${last}?`;
}

/**
 * What to say of the field at `path`, whose last part is none of the `fields` of `entity`: "Unknown
 * field "naem" on Game. Did you mean "name"?".
 */
export function unknownField(entity: string, path: string, fields: readonly string[]): string {
  const parts = path.split(".");
  const field = parts.pop() as string;
  const meant = fieldMeant(field, fields);
  const unknown =
    parts.length === 0
      ? `Unknown field ${quoted(field)} on ${entity}`
      : `Unknown field ${quoted(path)}: ${entity} has no field ${quoted(field)}`;
  if (meant === undefined) return unknown;
  // The field alone when the path is too long to be quoted whole.
  const whole = [...parts, meant].join(".");
  return unknown + didYouMean([whole.length > 100 ? meant : whole]);
}
