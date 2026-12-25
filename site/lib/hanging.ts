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

/** What closes a line is never alone on the next one: a bracket, the \ of a shell, the () of a Map<string, Game>(). */
const END = /(?:(?<=\S) (?:[^\s<>&]|&\w+;){1,3}|&gt;\(\);?| <span class="t-k">\\<\/span>)$/;
/** A quoted text, with the "from" of an import before it and what closes after it. */
const QUOTED =
  /(<span class="t-k">from<\/span> )?(<span class="t-s">(["'`])(?:<[^>]*>|\\.|(?!\3)[^<\\])*\3<\/span>)(?:[,)\];:]|<span class="t-p">[^<]*<\/span>)*(?:<span class="nb">.*$)?/g;
/** An address too long for a line is cut after a slash, or at a dot of its host. */
const ADDRESS = /(<span class="t-s">["'`]?https?:\/\/)([^</]*)([^<]*)/g;
/** The fields of a relation: release_dates.date_format. */
const PATH = /["'`(]*\w+(?:\.\w+)+(?:\.(?:\*|<span class="t-k">\*<\/span>))?[,;)]*["'`]?(?![^<]*>)/g;

/** A call goes on before a dot, or "norma" ends one line and "lly" begins the next. */
const atDots = (html: string) =>
  `>${html}<`
    .replace(
      />(?!https?:)([^<"'`]*)</g,
      (_, t: string) =>
        `>${t
          .replace(/(?<=\w\w|[)\]])\.(?=[A-Za-z_]|$)/g, "<wbr>.")
          .replace(/^\./, "<wbr>.")
          .replaceAll("process<wbr>.env", "process.env")}<`,
    )
    // findByExternalIds(ExternalGameSource: kept together, the two leave an empty line, then are cut in a word.
    .replace(/(\w+)<\/span>\((?=(\w+))/g, (call, name: string, first: string) =>
      name.length + first.length >= NAME ? `${call}<wbr>` : call,
    )
    .slice(1, -1);
// The one name wider than a phone's line: rating_content_descriptions.
const inPath = (path: string) =>
  path.replace(/\.(?![^<]*>)/g, "<wbr>.").replace(/(\w{12,}_)(?=\w{10,})/g, "$1<wbr>");
/** A path wider than such a line is cut at its dots there. Any other one is never cut. */
const longPaths = (html: string) =>
  html.replace(PATH, (path) => (textOf(path).length > NAME ? whole(inPath(path)) : path));

/** A coloured line, with the places where it may be cut. */
export function cuts(html: string, lang: string) {
  const held = html.replace(END, '<span class="nb">$&</span>').replace(/=(?:<\/span>)?(?=[$\w])/g, "$&<wbr>");
  const line = (lang === "apicalypse" ? held : atDots(held)).replace(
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
  return out + (lang === "apicalypse" ? longPaths(line.slice(last)) : line.slice(last));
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
