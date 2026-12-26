// "Did you mean": which names are a typing mistake away from what was written.

/** Longest text compared: no field, and hardly any name, is as long. */
const LONGEST = 100;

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
  if (Math.abs(a.length - b.length) > most || a.length > LONGEST || b.length > LONGEST)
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
 * How far a name is from what was typed, both in lower case:
 * - 0 when it holds it as words, or differs by a space or a sign ("gameboy", "assassins creed");
 * - a little more inside a word ("ea" in "team17");
 * - then the typing mistakes between the two, and half a one more for the start of a longer name:
 *   "bethseda" is 1.5 from "bethesda softworks";
 * - last, a name that stands in the text: "nintendo co., ltd." holds "nintendo".
 *
 * `Infinity` when they have nothing to do with each other.
 */
export function distance(typed: string, name: string): number {
  const letters = lettersIn(typed);
  if (letters !== "" && letters === lettersIn(name)) return 0;
  if (name.includes(typed)) return wordsIn(name).includes(wordsIn(typed)) ? 0 : 0.25;
  const most = forgiven(typed);
  const start = name.split(" ").slice(0, typed.split(" ").length).join(" ");
  const near = Math.min(changes(typed, name, most), changes(typed, start, most) + 0.5);
  if (near !== Number.POSITIVE_INFINITY) return near;
  const words = wordsIn(name);
  return words.length > 4 && wordsIn(typed).includes(words) ? MOST + 1 : Number.POSITIVE_INFINITY;
}

/** "firstReleaseDate" is written as `first_release_date`. */
const bare = (field: string) => field.toLowerCase().replace(/[^a-z0-9]/g, "");

/** The field that one that does not exist was meant for: a typing mistake, other capitals, a part of its name. */
function fieldMeant(field: string, fields: readonly string[]): string | undefined {
  const typed = bare(field);
  const most = forgiven(typed);
  let near: string | undefined;
  let least = most + 1;
  for (const name of fields) {
    const count = changes(typed, bare(name), most);
    if (count < least) {
      least = count;
      near = name;
    }
  }
  if (typed.length > 2) near ??= fields.find((name) => bare(name).startsWith(typed));
  if (typed.length > 3) near ??= fields.find((name) => bare(name).includes(typed));
  return near;
}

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
      ? `Unknown field "${field}" on ${entity}`
      : `Unknown field "${path}": ${entity} has no field "${field}"`;
  return unknown + didYouMean(meant === undefined ? [] : [[...parts, meant].join(".")]);
}
