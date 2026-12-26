// What a typed text asks IGDB for, and how well a name answers it: used by `searchAll()`.
import { clean, digitsOf, LONGEST, NUMERALS, plain } from "../core/titles";
import { literal } from "./where";

/** Words sent to IGDB, and letters of each. The names it returns are compared with the text up to `LONGEST`. */
const MOST_WORDS = 8;
const MOST_LETTERS = 24;

/** Letters that names write with an accent and people without: é, ö, ñ, ç. */
const ACCENTED = /[aeiouync]/;
/** The same in every language IGDB has titles in: ź, ś, ł, ё. */
const ACCENTED_ANYWHERE = [/[aeiouycnszlе]/, /[aeiouyе]/];

/** Letters, or digits, that a pattern needs for IGDB to look it up rather than read its whole table. */
const LOOKED_UP = 3;

/** "f.e.a.r." or "p.t.": single letters between dots. */
const ACRONYMS = /(?<![\p{L}\p{N}])\p{L}(?:\.\p{L})+(?![\p{L}\p{N}])/gu;
/** The same once in words: "f'e'a'r". */
const ACRONYM = /^\p{L}(?:['’]\p{L})+$/u;
/** Between a word and its number typed without a space: "witcher3", "fifa22". */
const GLUED = /(?<=\p{L})(?=\d)|(?<=\d)(?=\p{L})/gu;

/** What the user typed, as words in lower case with their accents. "and" and "&" count for nothing. */
export function wordsOf(term: string): string[] {
  const words = clean(term)
    .slice(0, LONGEST)
    .normalize("NFKC")
    .toLowerCase()
    .replace(ACRONYMS, (letters) => letters.replace(/\./g, "'"))
    .split(/[^\p{L}\p{M}\p{N}'’]+/u)
    .map((word) => word.replace(/^['’]+|['’]+$/g, ""))
    .filter((word) => word !== "");
  const some = words.filter((word) => word !== "and");
  return some.length > 0 ? some : words;
}

/**
 * The filter for names that hold every word, in any order, whatever their accents and numerals. It
 * lets a few others through: "maria" for "mario". In a pattern, `_` is any one character.
 */
export function holdsWords(words: readonly string[]): string {
  const each = different(words);
  // Words this short stand inside others: "it" in "city". A longer word beside them narrows enough.
  const short = each.every((word) => word.length <= LOOKED_UP && !otherScript(word));
  return sent(each)
    .map((word) => {
      const patterns = spellings(word, each.length > 1).flatMap((spelling) =>
        short
          ? [`${literal(spelling)}*`, `*${literal(` ${spelling}`)}*`, `*${literal(`-${spelling}`)}*`]
          : [`*${literal(spelling)}*`],
      );
      return `(${patterns.map((pattern) => `name ~ ${pattern}`).join(" | ")})`;
    })
    .join(" & ");
}

/** The filter for names that are this word alone: "doom", and "pokémon" for "pokemon". */
export function isWord(word: string): string {
  const names = sent([word]).flatMap((some) =>
    spellings(some, false).map((name) => `name ~ ${literal(name)}`),
  );
  return `(${names.join(" | ")})`;
}

/** A word typed twice is looked for once: "The Legend of Zelda: The Ocarina of Time". */
const different = (words: readonly string[]) => [...new Set(words)];

/** The words as IGDB is asked for them, fewer and shorter than those of a very long text. */
export const sent = (words: readonly string[]) =>
  words.slice(0, MOST_WORDS).map((word) => [...word].slice(0, MOST_LETTERS).join(""));

/** The ways a name may write a word: "7" or "vii", "assassins" or "assassin's", "pokemon" or "pokémon". */
function spellings(word: string, among: boolean): string[] {
  const numeral = numeralOf(word) ?? digitsOf(word);
  if (numeral || /^\d+$/.test(word)) return numeral ? [word, numeral] : [word];
  const parts = word.split(/['’]+/);
  const joined = anyAccent(parts.join(""));
  if (parts.length > 1) return [joined, anyAccent(parts.join("_"))];
  const found = new Set([joined]);
  if (joined !== word) return [...found];
  if (among || word.length > LOOKED_UP + 1) {
    for (let i = 0; i < word.length; i++) {
      if (!ACCENTED.test(word[i] as string)) continue;
      if (Math.max(i, word.length - i - 1) >= LOOKED_UP)
        found.add(`${word.slice(0, i)}_${word.slice(i + 1)}`);
    }
  }
  // "assassin's" for "assassins", "don't" for "dont", "it's" for "its", "you're" for "youre".
  const apart = word
    .replace(/(?<=..)s$|(?<=n)t$/, "_$&")
    .replace(/^(?:i|you|we|they)(?=(?:m|re|ve|ll|d)$)/, "$&_");
  if (among || apart.split("_").some((letters) => letters.length >= LOOKED_UP)) found.add(apart);
  found.add(unglued(word));
  found.add(
    unglued(word).replace(/%(\d+)$/, (end, number) => (numeralOf(number) ? `%${numeralOf(number)}` : end)),
  );
  return [...found];
}

/** "witcher%3" for "witcher3". Not for "re4": "re%4" would find any name with both. */
const unglued = (word: string) => (/^\p{L}{3,}\d/u.test(word) ? word.replace(GLUED, "%") : word);

const isNumber = (word: string) => /^\d+$/.test(word) || digitsOf(word) !== undefined;

/** "vii" for "7". */
export const numeralOf = (digits: string) => (/^\d+$/.test(digits) && NUMERALS[Number(digits)]) || undefined;

/** A letter typed with its accent is any character: the name may have it without. */
function anyAccent(word: string): string {
  return lettersOf(word)
    .map((letter) => (plain(letter) === letter ? letter : "_"))
    .join("");
}

/** The letters of a word, each with its marks: "İ" in lower case is an "i" and a dot. */
const lettersOf = (word: string): string[] => word.match(/\P{M}\p{M}*|\p{M}+/gu) ?? [];

/** The filter for titles that hold the words in this order, as typed. */
export function holdsInOrder(words: readonly string[]): string {
  return `name ~ *${literal(inOrder(different(words)))}*`;
}

/** The same, whatever the accents: "pokemon ecarlate" finds "Pokémon Écarlate". */
export function holdsInOrderAnyAccent(words: readonly string[]): string {
  return `name ~ *${literal(anyAccentInOrder(different(words)))}*`;
}

/** The words in this order in a pattern, each letter that can have an accent as any character. */
export function anyAccentInOrder(words: readonly string[]): string {
  for (const letters of ACCENTED_ANYWHERE) {
    const pattern = inOrder(
      words.map((word) => {
        const digits = otherScript(word); // "３" beside kana
        return lettersOf(word)
          .map((letter) =>
            letters.test(letter) || plain(letter) !== letter || (digits && /\d/.test(letter)) ? "_" : letter,
          )
          .join("");
      }),
    );
    if (pattern.replace(/[_%]/g, "").length > LOOKED_UP) return pattern;
  }
  return inOrder(words);
}

/**
 * The patterns of a whole name whatever its accents, "p_k_m_n" for "pokemon": each letter that can
 * have one is any character, or one of them at a time when that leaves too little to look up ("zoe").
 */
export function whateverAccents(name: string): string[] {
  const letters = lettersOf(name.normalize("NFKC").toLowerCase());
  const accented = (letter: string, can: RegExp) => can.test(letter) || plain(letter) !== letter;
  for (const can of ACCENTED_ANYWHERE) {
    const pattern = letters.map((letter) => (accented(letter, can) ? "_" : letter));
    if (pattern.filter((letter) => /[\p{L}\p{N}]/u.test(letter)).length > LOOKED_UP)
      return [pattern.join("")];
  }
  return letters.flatMap((letter, i) =>
    accented(letter, ACCENTED) ? [[...letters.slice(0, i), "_", ...letters.slice(i + 1)].join("")] : [],
  );
}

/** In a pattern, `%` is any characters, or none: "cs%go" finds "CS:GO" and "CSGO". */
export function inOrder(words: readonly string[]): string {
  const some = sent(words);
  const cut = some.length < words.length || some.at(-1) !== words.at(-1);
  const pattern = some
    .map((word) => unglued(word).replace(/['’]/g, ACRONYM.test(word) ? "_" : "%"))
    .join("%");
  return cut ? `${pattern}%` : pattern;
}

/** Whether a text has letters of another script than Latin: "ウィッチャー", "Ведьмак". */
export function otherScript(text: string): boolean {
  return /(?=\p{L})\P{Script=Latin}/u.test(text);
}

/**
 * What a match is worth, in the unit of a game's fame, the logarithm of its ratings: a point weighs as
 * much as 2.7 times the ratings. Measured on 460 texts, where it changes little within half a point.
 */
const WORTH = {
  /** "doom" for "Doom". */
  exact: 4,
  /** "cs go" for "CSGO". */
  exactUnspaced: 3.5,
  /** "doom" for "Doom Eternal". */
  starts: 2,
  /** "witcher" for "The Witcher". */
  holds: 1,
  /** "cyberpu" for "Cyberpunk 2077", "stalker 2" for "S.T.A.L.K.E.R. 2: Heart of Chornobyl". */
  startsUnfinished: 0.5,
  /** "breath of the w" for "The Legend of Zelda: Breath of the Wild". */
  holdsUnfinished: -0.5,
  /** "wild hunt witcher" for "The Witcher 3: Wild Hunt". */
  scattered: -3,
  /** The same when the last word is a letter so far: "witcher wild h". */
  scatteredLetter: -5,
};

/** From this worth on, the name is what was typed. */
export const EXACT = WORTH.exactUnspaced;

/** Compares names with what was typed, its last word whole or not. */
export function matcher(words: readonly string[], whole = false): (name: string) => number | undefined {
  const typed = plain(words.join(" "));
  /** The texts looked for. */
  const asked = new Map<string, Asked>();
  const add = (text: string, whole: boolean) => {
    if (asked.has(text)) return;
    const all = text.split(" ");
    const each = different(all).map((word) => ({
      word,
      // A number is whole, and so is a letter alone, but for one being typed: "witcher wild h".
      whole: isNumber(word) || (/^\D$/.test(word) && (whole || all.indexOf(word) < all.length - 1)),
    }));
    // The longest first: "star" leaves "stars" to "stars".
    each.sort((a, b) => b.word.length - a.word.length);
    asked.set(text, { text, whole, unspaced: text.replace(/ /g, ""), words: each });
  };
  for (const text of [
    typed.replace(/['’]/g, ""),
    typed.replace(/['’]/g, " "), // "p.t." for "P.T."
    typed.replace(/['’]/g, "").replace(GLUED, " "),
  ]) {
    add(text, whole);
    // "gta 5" is also "gta v", which is then not the start of "GTA Vice City".
    for (const turned of [
      text.replace(/\S+/g, (word) => digitsOf(word) ?? word),
      text.replace(/\S+/g, (word) => numeralOf(word) ?? word),
    ])
      add(turned, whole || lastWord(turned) !== lastWord(text));
  }
  return (name) => {
    let best: number | undefined;
    for (const read of readings(name))
      for (const text of asked.values()) {
        const worth = worthOf(read, text);
        if (worth !== undefined && (best === undefined || worth > best)) best = worth;
      }
    return best;
  };
}

/** A text looked for in the names. */
interface Asked {
  text: string;
  /** Whether its last word is whole, and not one being typed. */
  whole: boolean;
  unspaced: string;
  words: readonly { word: string; whole: boolean }[];
}

/** A name in the form it is compared in, its apostrophes left out, then as spaces: "l'étrange" is "letrange" or "l etrange". */
function readings(name: string): Set<string> {
  const text = plain(clean(name));
  return new Set(
    [text.replace(/['’]/g, ""), text].map((reading) => {
      const words = reading
        .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
        .trim()
        .split(" ");
      const some = words.filter((word) => word !== "and");
      return (some.length > 0 ? some : words).join(" ");
    }),
  );
}

const lastWord = (text: string) => text.slice(text.lastIndexOf(" ") + 1);

function worthOf(name: string, { text, whole, unspaced, words }: Asked): number | undefined {
  if (name === text) return WORTH.exact;
  const spaced = ` ${name} `;
  if (spaced.startsWith(` ${text} `)) return WORTH.starts;
  // Japanese and Chinese have no spaces: the text stands anywhere.
  if (spaced.includes(` ${text} `) || (otherScript(text) && name.includes(text))) return WORTH.holds;
  const nameUnspaced = name.replace(/ /g, "");
  // "kh 2" is "KH2", but "i t" is not "It".
  const long = unspaced.length > LOOKED_UP || /\d/.test(unspaced);
  if (long && nameUnspaced === unspaced) return WORTH.exactUnspaced;
  if (!whole) {
    if (spaced.startsWith(` ${text}`) || (long && nameUnspaced.startsWith(unspaced)))
      return WORTH.startsUnfinished;
    if (spaced.includes(` ${text}`)) return WORTH.holdsUnfinished;
  }
  // Each word at the start of a word of its own: "chrono c" is not "Chrono Trigger".
  const left = name.split(" ");
  const holdsEach = words.every(({ word, whole }) => {
    if (otherScript(word)) return name.includes(word);
    const at = whole ? left.indexOf(word) : left.findIndex((one) => one.startsWith(word));
    if (at >= 0) left.splice(at, 1);
    return at >= 0;
  });
  if (!holdsEach) return undefined;
  return !whole && words.length > 1 && / \D$/.test(text) ? WORTH.scatteredLetter : WORTH.scattered;
}
