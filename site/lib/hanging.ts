import { type InkLang, ink } from "./ink";

// A line of code too long for its box goes on two characters under its own
// start, as a formatter would indent it. Where it is cut is one rule, for the
// codes written at build and for those a page writes: before a dot, or before
// a text that the next line holds whole.

/** What a line holds on the narrowest phone, the longest name kept whole there, and the longest text. */
const ROOM = 32;
const NAME = 24;
const TEXT = 30;
const textOf = (html: string) => html.replace(/<[^>]*>/g, "").replace(/&\w+;/g, "&");
const whole = (html: string) => `<span class="cs">${html}</span>`;

/**
 * What closes a line is never alone on the next one: its last signs ( && {,
 * ?? []), }[]>(, the \ of a shell), a last word as short, the () of a
 * Map<string, Game>().
 */
const END =
  /(?:(?<=\S)(?: (?:(?:<span class="t-[a-z]+">)?(?:[^\w\s"'`$<>&]|&\w+;)+(?:<\/span>)?)+)+|(?<=\S) (?:[^\s<>&]|&\w+;){1,3}|&gt;\(\);?)$/;
/** A quoted text, with the "from" of an import or the f of Python before it, and what closes after it. */
const QUOTED =
  /(<span class="t-k">(?:from<\/span> |f<\/span>))?(<span class="t-s">(["'`])(?:<[^>]*>|\\.|(?!\3)[^<\\])*\3<\/span>)(?:[,)\];:]|<span class="t-p">[^<]*<\/span>)*(?:<span class="nb">.*$)?/g;
/** An address too long for a line is cut after a slash, or at a dot of its host. */
const ADDRESS = /(<span class="t-s">["'`]?https?:\/\/)([^</]*)([^<]*)/g;
/** The fields of a relation: release_dates.date_format. The & or the | before it goes with it. */
const PATH =
  /(?:(?:<span class="t-k">)?(?:&amp;|\|)(?:<\/span>)? )?["'`(]*\w+(?:\.\w+)+(?:\.(?:\*|<span class="t-k">\*<\/span>))?[,;)]*["'`]?(?![^<]*>)/g;
/** The ids of a list: (48,167). */
const LIST = /\((?:(?:<span class="t-n">)?\d+(?:<\/span>)?,?)+\)/g;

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
          .replace(/(?<=\w\w|[)\]])\??\.(?=[A-Za-z_]|$)/g, "<wbr>$&")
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
/** A path or a list wider than such a line is cut there, at its dots or after a comma. Any other one is never cut. */
const longOnes = (html: string, room: number) => {
  const long = (part: string) => textOf(part).replace(/^[&|] /, "").length > room;
  return html
    .replace(PATH, (path) => (long(path) ? whole(inPath(path)) : path))
    .replace(LIST, (list) => (long(list) ? list.replaceAll(",", ",<wbr>") : list));
};

/** A coloured line, with the places where it may be cut. */
export function cuts(html: string, lang: string) {
  // The rest of a line goes on two characters under its start.
  const room = Math.min(NAME, ROOM - 2 - textOf(html).search(/\S|$/));
  let held = html.replace(END, '<span class="nb">$&</span>').replace(/=(?:<\/span>)?(?=[$\w])/g, "$&<wbr>");
  if (lang === "sh")
    held = held.replace(DASHED, (word) => (word.length > NAME ? word : `<span class="nb">${word}</span>`));
  const own = (text: string) => longOnes(text, room);
  const line = (["sh", "apicalypse"].includes(lang) ? held : atDots(held).replace(WITHIN, own)).replace(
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
    out += lang === "apicalypse" ? own(before) : before;
    // A short name stays with the call it is given to: .select("name") goes on whole.
    if (!from && !/[ /-]/.test(text) && glued.length + text.length <= NAME) out += quoted;
    else if (/^.https?:/.test(text)) out += whole(quoted);
    else if (!text.includes(" ")) out += whole(inPath(quoted));
    else out += text.length <= TEXT ? whole(quoted) : own(quoted);
    last = m.index + quoted.length;
  }
  out += lang === "apicalypse" ? own(line.slice(last)) : line.slice(last);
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
