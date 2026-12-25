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

/** Trailing edition and platform labels, after a separator or not: " - GOTY Edition", "(PS5)". */
const SUFFIXES = [
  /\s*[([][^)\]]*[)\]]\s*$/,
  new RegExp(`\\s*[-–—:,]?\\s*\\b(?:the\\s+)?(?:(?:${EDITION_WORDS})\\s+)+(?:edition|version)\\s*$`, "i"),
  /\s*[-–—:,]?\s*\b(?:goty|director'?s cut)\s*$/i,
  /\s*[-–—:,]?\s*\b(?:PS4|PS5|PS4\s*(?:&|and|\/)\s*PS5|Xbox One|Xbox Series X\|S|Nintendo Switch)(?:\s+edition)?\s*$/i,
];

const MACHINE =
  "PS[2-5]|PS ?Vita|PlayStation ?[2-5]|Xbox(?: 360| One| Series(?: X)?(?: ?[|/&] ?S)?)?|Nintendo Switch(?: 2)?|PC|Windows(?: ?1[01])?|Win ?1[01]";
const MACHINES = `(?:${MACHINE})(?:\\s*(?:[,&/+|]|and)\\s*(?:${MACHINE}))*`;

/**
 * What a store adds for a machine or a sale: "PS5 Version", "for Windows 10", "Pre-Order", "Closed
 * Beta". IGDB has games of their own named this way ("Minecraft: PlayStation 4 Edition"): only a
 * store's title loses it. Read on 20,000 titles of eight stores.
 */
const STORE_SUFFIXES = [
  `(?:for\\s+)?${MACHINES}(?:\\s+(?:edition|version|bundle))?`,
  "for\\s+(?:Mac|OS ?X|Linux|Steam)|(?:Console|Mac|Steam|Free|Legacy)\\s+(?:edition|version)",
  "cross-gen(?:\\s+[\\w-]+)?\\s+(?:bundle|edition|version)",
  "(?:digital\\s+)?pre-? ?orders?(?:\\s+(?:edition|bundle|bonus|exclusive))?",
  "(?:(?:open|closed|public)\\s+)?(?:beta|alpha)(?:\\s+test)?|early access|game preview|demo|(?:free\\s+)?trial",
  "digital(?:\\s+(?:edition|version|download))?|full\\s+(?:version|game)|premium",
  "(?:the\\s+)?complete season|season\\s+(?:1|one)",
  "DLC|expansion(?:\\s+pack)?",
].map(
  (label) =>
    new RegExp(
      `\\s*[-–—:,|]?\\s*(?:[([]\\s*(?:${label})\\s*[)\\]]|(?<![\\p{L}\\p{N}])(?:${label}))\\s*$`,
      "iu",
    ),
);
STORE_SUFFIXES.push(
  // Of too few letters, or in too many names, to be told from them without a separator.
  /\s+[-–—|(]\s*(?:mac|os ?x|linux|steam|multiplayer|single ?player)\)?\s*$/i,
  /\s*\+\s*(?:(?:original|digital)\s+)*(?:soundtrack|OST|art ?book)\s*$/i,
);

/** An edition as the stores of other countries write it: "Édition Standard", "Edición Juego del Año", "Deluxe-Edition". */
const EDITIONS_ELSEWHERE = [
  /\s*[-–—:,]?\s*(?<![\p{L}\p{N}'’])(?:édition|edición|edizione|edição)(?:\s+[\p{L}\p{N}'’-]+){1,4}\s*$/iu,
  /\s*[-–—:,]?\s*(?<![\p{L}\p{N}'’])edition\s+(?:digitale?\s+)?(?:standard|deluxe|ultimate|collector|complète|définitive)\s*$/iu,
  /\s*[-–—:,]?\s*(?<![\p{L}\p{N}'’])(?:digitale?[\s-]+)?(?:standard|deluxe|ultimate|gold|premium|complete)-edition\s*$/iu,
];

/** What a store adds in front: "EA SPORTS FIFA 23", "[Chilla's Art] Parasocial". */
const STORE_PREFIX =
  /^(?:\[[^\]]+\]|(?:EA SPORTS|Disney|DreamWorks|T(?:om )?C(?:lancy)?['’]s|Sid Meier['’]s)(?=[\s:•/-]))[\s:•/-]*(?=\S)/i;

/** The title without what a store adds to it, for a machine or a sale: "Yakuza 0 for Windows 10". */
export const withoutStoreLabels = (title: string) => without(STORE_SUFFIXES, title);

/** The title without the brand in front. */
export const withoutStorePrefix = (title: string) => title.replace(STORE_PREFIX, "");

/** The title without its trailing edition and platform labels, or the title when that leaves nothing. */
export const withoutEdition = (title: string, { store = false } = {}) =>
  // The longest first: "for PS5" before "PS5".
  without(store ? [...STORE_SUFFIXES, ...EDITIONS_ELSEWHERE, ...SUFFIXES] : SUFFIXES, title);

function without(suffixes: readonly RegExp[], title: string): string {
  let base = title;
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
    .map((word) => digitsOf(word) ?? (word === "goty" ? "game of the year" : word))
    .join(" ");
}
