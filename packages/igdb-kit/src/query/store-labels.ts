// What a store adds to a game's title, and IGDB leaves out: used by `games.match()`.
import { type Cut, cut, without, withoutEdition } from "../core/titles";

const MACHINE =
  "PS[2-5]|PS ?Vita|PlayStation ?[2-5]|Xbox(?: 360| One| Series(?: X)?(?: ?[|/&] ?S)?)?|Nintendo Switch(?: 2)?|Win(?:dows)? ?1[01]";
const AND = "\\s*(?:[,&/+|]|and)\\s*";
const ANY = `(?:${MACHINE}|PC|Windows)`;
const MACHINES = `${ANY}(?:${AND}${ANY})*`;

/** At the end of a title, after a sign or not, or in brackets: "PS5", "- PS5", "(PS5)". */
const atTheEnd = (label: string) =>
  cut(
    new RegExp(
      `\\s*[-–—:,|]?\\s*(?:[([]\\s*(?:${label})\\s*[)\\]]|(?<![\\p{L}\\p{N}])(?:${label}))\\s*$`,
      "iu",
    ),
  );

/** After a sign or in brackets alone. */
const afterASign = (label: string) =>
  cut(
    new RegExp(
      `\\s*(?:[([]\\s*(?:${label})\\s*[)\\]]|(?:[:,|]|(?<=\\s)[-–—]|[-–—](?=\\s))\\s*(?:${label}))\\s*$`,
      "iu",
    ),
  );

/** After two words or more. */
const afterWords = (label: string): Cut => {
  const off = atTheEnd(label);
  return (title) => {
    const rest = off(title);
    return /\S\s+\S/.test(rest) ? rest : title;
  };
};

/**
 * IGDB has games of their own named this way ("Minecraft: PlayStation 4 Edition"): only a store's
 * title loses these. Read on 20,000 titles of eight stores.
 */
const LABELS: readonly Cut[] = [
  ...[
    `for\\s+${MACHINES}|${MACHINES}\\s+(?:edition|version|bundle)`, // before "PS5" alone
    `(?:(?:PC|Windows)${AND})*(?:${MACHINE})(?:${AND}${ANY})*`,
    "for\\s+(?:Mac|OS ?X|Linux|Steam)|(?:Console|Mac|Steam|Free|Legacy)\\s+(?:edition|version)",
    "cross-gen(?:\\s+[\\w-]+)?\\s+(?:bundle|edition|version)",
    "(?:digital\\s+)?pre-? ?orders?(?:\\s+(?:edition|bundle|bonus|exclusive))?",
    "(?:open|closed|public)\\s+(?:beta|alpha)(?:\\s+test)?|(?:beta|alpha)\\s+test",
    "early access|game preview|free\\s+trial|full\\s+(?:version|game)",
    "digital\\s+(?:edition|version|download)",
    "(?:the\\s+)?complete season|season\\s+(?:1|one)",
  ].map(atTheEnd),
  // These also end names: "Street Fighter Alpha", "Time Trial", "Big Mac".
  ...[
    MACHINES,
    "beta|alpha|trial|demo|digital|premium|DLC|expansion(?:\\s+pack)?",
    "mac|os ?x|linux|steam|multiplayer|single ?player",
  ].map(afterASign),
  // And these short names: "Broken Windows", "Tech Demo".
  afterWords("PC|Windows|beta|demo|premium|DLC|expansion(?:\\s+pack)?"),
  cut(/\s*\+\s*(?:(?:original|digital)\s+)*(?:soundtrack|OST|art ?book)\s*$/i),
];

/** An edition as the stores of other countries write it: "Édition Standard", "Edición Juego del Año", "Deluxe-Edition". */
const EDITIONS_ELSEWHERE: readonly Cut[] = [
  /\s*[-–—:,]?\s*(?<![\p{L}\p{N}'’])(?:édition|edición|edizione|edição)(?:\s+[\p{L}\p{N}'’-]+){1,4}\s*$/iu,
  /\s*[-–—:,]?\s*(?<![\p{L}\p{N}'’])edition\s+(?:digitale?\s+)?(?:standard|deluxe|ultimate|collector|complète|définitive)\s*$/iu,
  /\s*[-–—:,]?\s*(?<![\p{L}\p{N}'’])(?:digitale?[\s-]+)?(?:standard|deluxe|ultimate|gold|premium|complete)-edition\s*$/iu,
].map(cut);

/** What a store writes in front: "EA SPORTS FIFA 23", "[Chilla's Art] Parasocial". */
const PREFIX =
  /^(?:\[[^\]]+\]|(?:EA SPORTS|Disney(?:['’]s)?|DreamWorks|T(?:om )?C(?:lancy)?['’]s|Sid Meier['’]s)(?=[\s:•/-]))[\s:•/-]*(?=\S)/i;

/** The title without what a store adds to it for a machine or a sale: "Yakuza 0 for Windows 10". */
export const withoutStoreLabels = (title: string) => without(LABELS, title);

/** The title without its edition either. */
export const withoutStoreEdition = (title: string) =>
  withoutEdition(title, [...LABELS, ...EDITIONS_ELSEWHERE]);

/** The title without the brand in front. */
export const withoutStorePrefix = (title: string) => title.replace(PREFIX, "");

/** A title in the form it is compared in, its brand written one way: "Disney's Hercules" is "Disney Hercules". */
export const withPlainBrands = (key: string) =>
  key.replace(/\b(disney|marvel|dreamworks|tom clancy|sid meier)s\b/g, "$1");
