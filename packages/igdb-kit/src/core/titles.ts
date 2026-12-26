// How titles are compared: by `games.match()` and `duplicateCandidates()`.

/** Letters read of a text: no name in IGDB is as long. */
export const LONGEST = 300;

/** Without trademark signs and repeated spaces: "DARK SOULS™ III" -> "DARK SOULS III", "PlayStation®4" -> "PlayStation 4". */
export function clean(title: string): string {
  return title
    .replace(/(?<=[\p{L}\p{N}])[™®©℠]+(?=[\p{L}\p{N}])/gu, " ")
    .replace(/[™®©℠]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const EDITION_WORDS =
  "game of the year|goty|digital deluxe|deluxe|complete|definitive|ultimate|gold|premium|standard|special|collector'?s|launch|day one|day 1|enhanced|anniversary|legendary";

/** Takes a label off the end of a title that has it. */
export type Cut = (title: string) => string;
export const cut =
  (label: RegExp): Cut =>
  (title) =>
    title.replace(label, "");

/** Trailing edition and platform labels, after a separator or not: " - GOTY Edition", "(PS5)". */
const EDITIONS: readonly Cut[] = [
  /\s*[([][^)\]]*[)\]]\s*$/,
  new RegExp(`\\s*[-–—:,]?\\s*\\b(?:the\\s+)?(?:(?:${EDITION_WORDS})\\s+)+(?:edition|version)\\s*$`, "i"),
  /\s*[-–—:,]?\s*\b(?:goty|director'?s cut)\s*$/i,
  /\s*[-–—:,]?\s*\b(?:PS4|PS5|PS4\s*(?:&|and|\/)\s*PS5|Xbox One|Xbox Series X\|S|Nintendo Switch)(?:\s+edition)?\s*$/i,
].map(cut);

/** The title without its trailing edition and platform labels, nor what `others` take off. */
export const withoutEdition = (title: string, others: readonly Cut[] = []) =>
  // The longest first: "for PS5" before "PS5".
  without([...others, ...EDITIONS], title);

/** The title without its labels, one after the other: "(PS5)", then "- GOTY Edition". Never empty. */
export function without(cuts: readonly Cut[], title: string): string {
  let base = title;
  for (let changed = true; changed; ) {
    changed = false;
    for (const off of cuts) {
      const next = off(base).trim();
      if (next !== base && next !== "") {
        base = next;
        changed = true;
      }
    }
  }
  return base;
}

/** Sequel numerals, each at its number: `NUMERALS[7]` is "vii". */
export const NUMERALS: readonly string[] = " i ii iii iv v vi vii viii ix x xi xii xiii xiv xv xvi".split(
  " ",
);

const DIGITS = new Map(NUMERALS.map((numeral, number) => [numeral, String(number)]));
for (const letter of ["", "i", "x"]) DIGITS.delete(letter);

/** "7" for "vii". "I" and "X" are not read: they are also letters. */
export const digitsOf = (numeral: string): string | undefined => DIGITS.get(numeral);

/** Lower case, without accents: "Pokémon" is "pokemon". Kana keep their voicing marks: ガ is not カ. */
export function plain(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC") // puts back the kana voicing marks (ｶﾞ is ガ) and the hangul syllables
    .toLowerCase()
    .replace(/ł/g, "l")
    .replace(/ø/g, "o")
    .replace(/ı/g, "i")
    .replace(/đ/g, "d");
}

/**
 * The form titles are compared in: lower case, without accents, trademark signs, apostrophes or
 * punctuation, with sequel numerals as digits and "GOTY" spelled out.
 */
export function titleKey(title: string): string {
  return plain(title.replace(/[™®©℠]/g, ""))
    .replace(/['’`´]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .map((word) => digitsOf(word) ?? (word === "goty" ? "game of the year" : word))
    .join(" ");
}
