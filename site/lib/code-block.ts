// A block of code as the pages draw it: coloured at build, its comments set
// beside the lines, and under tabs where the docs write the same request
// without igdb-kit too.
import { createHighlighter } from "shiki";
import type { Both } from "./both-ways";
import { highlight } from "./code";
import { DEMOS } from "./demos";
import { LANGUAGE, TOKEN } from "./way";
import { CACHED, KEPT, TWICE, type Written, waysOf } from "./ways";

/** What a block without tabs calls its language. Any other one is plain text. */
const LANGS: Record<string, string> = {
  ts: "TypeScript",
  tsx: "TypeScript",
  js: "JavaScript",
  sh: "Shell",
  json: "JSON",
  sql: "SQL",
  python: "Python",
};
let hl: ReturnType<typeof createHighlighter> | null = null;
export const highlighter = () =>
  (hl ??= createHighlighter({ themes: ["github-dark-default"], langs: Object.keys(LANGS) }));

type CodeNote = { line: number; text: string; above: boolean };

/**
 * A comment leaves the code and is set beside it in the text's own face:
 * at the end of its line when there is room, else under it, never in a
 * bubble: nine of them to open, one by one, to learn what nine lines return.
 * The code still copies as it runs, without them.
 */
export function annotate(code: string) {
  const notes: CodeNote[] = [];
  const out: string[] = [];
  let pending: string[] = [];
  for (const raw of code.split("\n")) {
    const own = /^\s*\/\/\s?(.*)$/.exec(raw);
    if (own) {
      // A comment that reads as a value ({ … }, [ … ], "…", 42, null) is the
      // result of the line above it; any other one explains the next line.
      const text = own[1] as string;
      const prev = notes.at(-1);
      // { locale: "fr-CA",  goes on under itself: its next line is still the value.
      const open = !pending.length && prev?.line === out.length - 1 && !prev.above && isOpen(prev.text);
      if (open) prev.text += ` ${text.trim()}`;
      else if (out.length && !pending.length && VALUE.test(text)) {
        if (prev?.line === out.length - 1 && !prev.above) prev.text += ` ${text}`;
        else notes.push({ line: out.length - 1, text, above: false });
      } else pending.push(text);
      continue;
    }
    const tail = /^(.*?[^:\s].*?)\s+\/\/\s(.+)$/.exec(raw);
    const code = tail?.[1] ?? "";
    const real = tail !== null && (code.match(/["'`]/g) ?? []).length % 2 === 0;
    if (pending.length) notes.push({ line: out.length, text: pending.join(" "), above: true });
    pending = [];
    if (real) notes.push({ line: out.length, text: tail[2] as string, above: false });
    out.push(real ? code.replace(/\s+$/, "") : raw);
  }
  if (pending.length && out.length)
    notes.push({ line: out.length - 1, text: pending.join(" "), above: false });
  return { code: out.join("\n"), notes };
}
const isOpen = (t: string) =>
  /^\s*[{[]/.test(t) && (t.match(/[{[]/g) ?? []).length > (t.match(/[}\]]/g) ?? []).length;
/** A note that is a value, and reads as code. */
const VALUE = /^\s*([{["'`\d-]|null\b|undefined\b|true\b|false\b|=>|→)/;
const noteHtml = (n: CodeNote, before: string) => {
  const value = /^\s*(?:[{["'`]|-?\d+$|null$|true$|false$)/.test(n.text);
  // The last bracket of a value stays with it: alone on its line, it closed nothing the eye could see.
  const text = esc(value ? n.text.replace(/ (?=[}\]])/g, "\u00a0") : n.text).replace(
    /`([^`]+)`/g,
    "<code>$1</code>",
  );
  // The // is there for who reads the page without its styles, an assistant or a reader mode.
  return `<span class="cn${value ? " cn-v" : ""}"><span class="cn-s">${before}// </span>${text}</span>`;
};
// On a phone a long line goes on under itself, two characters in, and a call
// breaks before a dot, or "norma" ends one line and "lly" begins the next.
// A long name in a long call, findByExternalIds(ExternalGameSource, goes to the
// next line whole: kept together, the two leave an empty line, then are cut in
// a word.
const indentOf = (line = "") => (/^ */.exec(line)?.[0].length ?? 0) + 2;
const atDots = (html: string) =>
  html
    .replace(
      />([^<"'`]*)</g,
      (_, t: string) =>
        `>${t.replace(/(?<=\w\w|[)\]])\.(?=[A-Za-z_]|$)/g, "<wbr>.").replace(/^\./, "<wbr>.")}<`,
    )
    .replace(/(\w{8,})(?:<\/span><span[^>]*>)?\((?=(\w+))/g, (call, name: string, first: string) =>
      name.length + first.length > 28 ? `${call}<wbr>` : call,
    );
const esc = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A block that opens on the path of its file (`// lib/igdb.ts`) shows it over the code, and copies without it. */
const FILE = /^(?:\/\/|#) ((?:[\w@.[\]()-]+\/)*[\w@.[\]-]*\.(?:tsx?|m?js|json|py|local))\n([\s\S]*)$/;

type Highlighter = Awaited<ReturnType<typeof highlighter>>;

/** Code as it copies, and as coloured lines with its comments. */
function drawn(h: Highlighter, text: string, lang: string) {
  const { code, notes } = ["ts", "js", "tsx"].includes(lang) ? annotate(text) : { code: text, notes: [] };
  const lines = code.split("\n");
  // Shiki does not know Apicalypse: it has the colours of the reference's own code.
  const own = () =>
    `<pre class="shiki"><code>${highlight(code)
      .split("\n")
      .map((line) => `<span class="line">${line}</span>`)
      .join("\n")}</code></pre>`;
  const coloured = lang === "apicalypse" ? own() : h.codeToHtml(code, { lang, theme: "github-dark-default" });
  let i = -1;
  const html = coloured
    // An address goes on from where it starts: whole on the next line, it left an empty one before it.
    .replace(/<span style="([^"]*)">(?=\s*["'`]?https?:\/\/[^\s<]*<\/span>)/g, '<span class="cu" style="$1">')
    .replace(/<span class="line">([\s\S]*?)<\/span>(?:\n|(?=<\/code>))/g, (_, inner) => {
      i++;
      const mine = notes.filter((x) => x.line === i);
      const own = indentOf(lines[i]);
      // A line of its own, over the code and at its indent.
      const up = mine
        .filter((x) => x.above)
        .map(
          (x) =>
            `<span class="line cn-up" style="--in:${own - 2}ch">${noteHtml(x, " ".repeat(own - 2))}\n</span>`,
        );
      const beside = mine.filter((x) => !x.above).map((x) => noteHtml(x, " "));
      // Each line ends on a real line break: without one, a page read as text gives the code on a single line.
      return `${up.join("")}<span class="line" style="--in:${lang === "text" ? 0 : own}ch">${atDots(inner) || " "}${beside.join("")}\n</span>`;
    });
  return { code, html };
}

/** The words are there for a screen reader: on a phone the eye has the signs alone. */
const COPY = '<button type="button" class="cb-copy" aria-label="Copy the code"><span>Copy</span></button>';
const runs = (demo: string) =>
  `<button type="button" class="cb-run" data-run="${demo}"><span>Try it</span></button>`;

const foot = (note?: string) =>
  note ? `<div class="panel-foot"><span class="note">${note}</span></div>` : "";
/** Under the code of cache(), what each call costs. */
const twice = `<div class="twice"><p>The same call, twice</p><dl>${[
  "First call",
  "Second call",
  "Two at once",
]
  .map((when, i) => {
    const [requests, how] = (TWICE[i] ?? "").split(", ");
    return `<div><dt>${when}</dt><dd><b>${requests}</b>${how ? `, ${how}` : ""}</dd></div>`;
  })
  .join("")}</dl></div>`;
/** Under releaseDate(), what the field says alone, then what the call gives. */
const readings = ({ of, field, call }: Both) =>
  `<div class="both"><p>${esc(of)}, without and with igdb-kit</p><dl>${[field, call]
    .map(({ code, as, gives, note }) => {
      const said = esc(note).replace(/`([^`]+)`/g, "<code>$1</code>");
      const parts = code
        .split(/(?=\.\w)/)
        .map(esc)
        .join("<wbr>");
      return `<div><dt><code>${parts}</code>${as ? ` ${as}` : ""}</dt><dd><b>${esc(gives)}</b><span>, </span></dd><dd>${said}</dd></div>`;
    })
    .join("")}</dl></div>`;

/** Over a code without igdb-kit: where its request goes, and what explains what it takes for known. */
const leadsTo = (asks: typeof TOKEN | undefined, to = "") =>
  asks
    ? `<div class="way-to">${to && `<span>${to}</span>`}<a href="${asks.href}">${asks.text}</a></div>`
    : "";
const token = (code: string) => (code.includes("IGDB_TOKEN") ? TOKEN : undefined);

type Framed = {
  /** The demo that Try it runs. */
  demo?: string;
  attributes?: string;
  /** What stands under the code and its answer. */
  after?: string;
};
const framed = (title: string, body: string, { demo, attributes = "", after = "" }: Framed = {}) =>
  `<div class="codeblock"${attributes}><div class="cb-head">${title}<span class="cb-tools">${COPY}${demo ? runs(demo) : ""}</span></div>${body}${after}</div>`;

/** One of the codes that write the same thing. */
type Tab = { id: string; name: string; code: string; body: string };
/** The codes under their tabs, the first one shown to whoever chose none. */
function tabbed(ways: Tab[], { attributes = "", ...around }: Framed = {}) {
  const tabs = ways.map(
    (w, i) =>
      `<button type="button" role="radio" aria-checked="${!i}" tabindex="${i ? -1 : 0}" data-tab="${w.id}"><span>${w.name}</span></button>`,
  );
  const codes = ways.map(
    (w) =>
      // Its name, for who reads the codes one after the other, without the tabs.
      `<div class="way" data-way="${w.id}" data-code="${esc(w.code)}"><span class="sr">${w.id === "apicalypse" ? "In" : "With"} ${w.name}:</span>${w.body}</div>`,
  );
  return framed(
    `<span class="seg" role="radiogroup" aria-label="Written with">${tabs.join("")}</span>`,
    codes.join(""),
    { ...around, attributes: ` data-ways="${ways.map((w) => w.id).join(" ")}"${attributes}` },
  );
}

/** Blocks of the docs that write one need several ways, each naming what it is written with. */
export const writtenBlock = (h: Highlighter, ways: Written[]) =>
  tabbed(
    ways.map(({ name, lang, code: text }) => {
      const { code, html } = drawn(h, text, lang);
      return { id: name === "igdb-kit" ? "kit" : name, name, code, body: leadsTo(token(code)) + html };
    }),
  );

/**
 * A block of a page. `example` gives the demo that runs its code: it then has
 * Try it, a place for the answer, and a tab for each way to write it by hand.
 */
export function codeBlock(
  h: Highlighter,
  text: string,
  lang = "",
  example: (code: string) => string | undefined = () => undefined,
  both?: Both,
) {
  const l = lang === "apicalypse" || LANGS[lang] ? lang : "text";
  const [, file, inFile] = FILE.exec(text) ?? [];
  const { code, html } = drawn(h, inFile ?? text, l);
  const demo = example(code);
  const part = demo ? DEMOS[demo]?.part : undefined;
  const answer = demo
    ? `<div class="cb-out" data-out="${demo}"${part ? ` data-part="${part}"` : ""}></div>`
    : "";
  const after = `${answer}${both ? readings(both) : ""}`;
  const others = file ? [] : waysOf(demo);
  if (!others.length)
    return framed(
      file
        ? `<span class="cb-file">${file}</span>`
        : `<span>${l === "apicalypse" ? "Apicalypse" : (LANGS[l] ?? "Text")}</span>`,
      html,
      { demo, attributes: ` data-code="${esc(code)}"`, after },
    );
  const under = demo === CACHED ? twice : "";
  const ways = others.map((w) => {
    const own = drawn(h, w.code, w.id === "fetch" ? "ts" : w.id);
    const to = leadsTo(w.id === "apicalypse" ? LANGUAGE : token(own.code), w.to);
    return { id: w.id, name: w.name, code: own.code, body: to + own.html + under + foot(w.note) };
  });
  return tabbed([{ id: "kit", name: "igdb-kit", code, body: html + under }, ...ways], {
    demo,
    attributes: KEPT[demo as string]?.apart ? " data-apart" : "",
    after,
  });
}
