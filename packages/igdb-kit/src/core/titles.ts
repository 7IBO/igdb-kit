// How titles are compared: by `games.match()` and `duplicateCandidates()`.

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

/** Trailing edition and platform labels, after a separator or not: " - GOTY Edition", "(PS5)". */
const SUFFIXES = [
  /\s*[([][^)\]]*[)\]]\s*$/,
  new RegExp(`\\s*[-–—:,]?\\s*\\b(?:the\\s+)?(?:(?:${EDITION_WORDS})\\s+)+(?:edition|version)\\s*$`, "i"),
  /\s*[-–—:,]?\s*\b(?:goty|director'?s cut)\s*$/i,
  /\s*[-–—:,]?\s*\b(?:PS4|PS5|PS4\s*(?:&|and|\/)\s*PS5|Xbox One|Xbox Series X\|S|Nintendo Switch)(?:\s+edition)?\s*$/i,
];

const CONSOLE =
  "PS[2-5]|PS ?Vita|PlayStation ?[2-5]|Xbox 360|Xbox One|Xbox Series X(?: ?[|/&] ?S)?|Nintendo Switch(?: 2)?";

/**
 * What a store adds for the machine: "PS5 Version", "for Xbox One", "- Cross-Gen Bundle". IGDB has
 * games of their own named this way ("Minecraft: PlayStation 4 Edition"): only a store's title loses it.
 */
const STORE_SUFFIXES = [
  new RegExp(
    `\\s*[-–—:,]?\\s*\\b(?:for\\s+)?(?:${CONSOLE})(?:\\s*(?:[,&/+|]|and)\\s*(?:${CONSOLE}))*(?:\\s+(?:edition|version))?\\s*$`,
    "i",
  ),
  /\s*[-–—:,]?\s*\b(?:PC|Windows(?: 1[01])?|Mac|Steam)\s+(?:edition|version)\s*$/i,
  /\s*[-–—:,]?\s*\bcross-gen(?:\s+[\w-]+)?\s+(?:bundle|edition|version)\s*$/i,
];

/** The title without its trailing edition and platform labels, or the title when that leaves nothing. */
export function withoutEdition(title: string, { store = false } = {}): string {
  let base = title;
  // The longest first: "for PS5" before "PS5".
  const suffixes = store ? [...STORE_SUFFIXES, ...SUFFIXES] : SUFFIXES;
  for (let changed = true; changed; ) {
    changed = false;
    for (const suffix of suffixes) {
      const next = base.replace(suffix, "");
      if (next !== base && next.trim() !== "") {
        base = next.trim();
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

/** The same as words: "Final Fantasy VII" is "final fantasy 7". "I" and "X" stay: they are also letters. */
export const ROMAN: Readonly<Record<string, string>> = Object.fromEntries(
  NUMERALS.flatMap((numeral, number) =>
    ["", "i", "x"].includes(numeral) ? [] : [[numeral, String(number)]],
  ),
);

/** Lower case, without accents: "Pokémon" is "pokemon". Kana keep their voicing marks: ガ is not カ. */
export function plain(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC") // puts back the kana voicing marks (ｶﾞ is ガ) and the hangul syllables
    .toLowerCase()
    .replace(/ł/g, "l")
    .replace(/ø/g, "o");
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
    .map((word) => ROMAN[word] ?? (word === "goty" ? "game of the year" : word))
    .join(" ");
}
