import { type InkLang, ink } from "./ink";

// A line of code too long for its box goes on two characters under its own
// start, as a formatter would indent it. Where it is cut is one rule, for the
// codes written at build and for those a page writes: before a dot, or before
// a text that the next line holds whole.

/** The longest name that the narrowest phone holds beside the indent of a line, and the longest text kept whole. */
const NAME = 24;
const TEXT = 30;
const textOf = (html: string) => html.replace(/<[^>]*>/g, "").replace(/&\w+;/g, "&");
const whole = (html: string) => `<span class="cs">${html}</span>`;

/**
 * What closes a line is never alone on the next one: a bracket, the }[]; of a
 * type, the \ of a shell, the () of a Map<string, Game>().
 */
const END = /(?:(?<=\S) (?:(?:[^\s<>&]|&\w+;){1,3}|\}\[\][;)]*)|&gt;\(\);?| <span class="t-k">\\<\/span>)$/;
/** A quoted text, with the "from" of an import or the f of Python before it, and what closes after it. */
const QUOTED =
  /(<span class="t-k">(?:from<\/span> |f<\/span>))?(<span class="t-s">(["'`])(?:<[^>]*>|\\.|(?!\3)[^<\\])*\3<\/span>)(?:[,)\];:]|<span class="t-p">[^<]*<\/span>)*(?:<span class="nb">.*$)?/g;
/** An address too long for a line is cut after a slash, or at a dot of its host. */
const ADDRESS = /(<span class="t-s">["'`]?https?:\/\/)([^</]*)([^<]*)/g;
/** The fields of a relation: release_dates.date_format. */
const PATH = /["'`(]*\w+(?:\.\w+)+(?:\.(?:\*|<span class="t-k">\*<\/span>))?[,;)]*["'`]?(?![^<]*>)/g;

/** The few names wider than a phone's line are cut after a word of theirs: rating_content_descriptions. */
const LONG = /(\w{12,}_)(?=\w{10,})/g;
/** The dashes of --env stay with it, and those of igdb-kit. */
const DASHED = /(?<![^\s>])[\w@/.-]+-[\w@/.=-]+/g;

/** A line of a text of several lines, which opens on no quote: a query in the code by hand. */
const WITHIN = /(?<=<span class="t-s">)[^<"'`]+(?=<\/span>)/g;

/** A call goes on before a dot, or "norma" ends one line and "lly" begins the next. */
const atDots = (html: string) =>
  `>${html}<`
    .replace(
      /(?<!"t-s")>(?!https?:)([^<"'`]*)</g,
      (_, t: string) =>
        `>${t
          .replace(/(?<=\w\w|[)\]])\.(?=[A-Za-z_]|$)/g, "<wbr>.")
          .replace(/^\./, "<wbr>.")
          .replaceAll("process<wbr>.env", "process.env")
          .replace(/\.\w{23,}[,;)]*/g, whole)}<`,
    )
    // findByExternalIds(ExternalGameSource: kept together, the two leave an empty line, then are cut in a word.
    .replace(/(\w+)<\/span>\((?=(\w+))/g, (call, name: string, first: string) =>
      name.length + first.length >= NAME ? `${call}<wbr>` : call,
    )
    .slice(1, -1);
const inPath = (path: string) => path.replace(/\.(?![^<]*>)/g, "<wbr>.");
/** A path wider than such a line is cut at its dots there. Any other one is never cut. */
const longPaths = (html: string) =>
  html.replace(PATH, (path) => (textOf(path).length > NAME ? whole(inPath(path)) : path));

/** A coloured line, with the places where it may be cut. */
export function cuts(html: string, lang: string) {
  let held = html.replace(END, '<span class="nb">$&</span>').replace(/=(?:<\/span>)?(?=[$\w])/g, "$&<wbr>");
  if (lang === "sh")
    held = held.replace(DASHED, (word) => (word.length > NAME ? word : `<span class="nb">${word}</span>`));
  const line = (["sh", "apicalypse"].includes(lang) ? held : atDots(held).replace(WITHIN, longPaths)).replace(
    ADDRESS,
    (_, start: string, host: string, rest: string) =>
      start + host.replaceAll(".", "<wbr>.") + rest.replace(/\/(?=\w|$)/g, "/<wbr>"),
  );
  let last = 0;
  let out = "";
  for (const m of line.matchAll(QUOTED)) {
    const [quoted, from, inside = ""] = m;
    const text = textOf(inside);
    const before = line.slice(last, m.index);
    const glued = /\S*$/.exec(textOf(before))?.[0] ?? "";
    out += lang === "apicalypse" ? longPaths(before) : before;
    // A short name stays with the call it is given to: .select("name") goes on whole.
    if (!from && !/[ /-]/.test(text) && glued.length + text.length <= NAME) out += quoted;
    else if (/^.https?:/.test(text)) out += whole(quoted);
    else if (!text.includes(" ")) out += whole(inPath(quoted));
    else out += text.length <= TEXT ? whole(quoted) : longPaths(quoted);
    last = m.index + quoted.length;
  }
  out += lang === "apicalypse" ? longPaths(line.slice(last)) : line.slice(last);
  return out.replace(LONG, "$1<wbr>");
}

/** Code as escaped, coloured HTML, one block per line. */
export function hanging(code: string, lang: InkLang) {
  return code
    .split("\n")
    .map((l) => {
      const n = (l.match(/^ */)?.[0].length ?? 0) + 2;
      return `<span class="line" style="--in:${n}ch">${cuts(ink(l, lang), lang) || " "}\n</span>`;
    })
    .join("");
}

/** The same for one call in a bubble, where its options go to the next line whole: { format: "webp" }). */
export const callHtml = (code: string, lang: InkLang) =>
  code
    .split(/ (?=\{ )/)
    .map((part, i) => (i ? ` ${whole(ink(part, lang))}` : cuts(ink(part, lang), lang)))
    .join("");
