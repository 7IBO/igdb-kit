// A block of code as the pages draw it: coloured at build, its comments set
// beside the lines, and under tabs where the docs write the same request
// without igdb-kit too.
import { createHighlighter } from "shiki";
import type { Both } from "./both-ways";
import { DEMOS } from "./demos";
import { cuts } from "./hanging";
import { ink, span } from "./ink";
import { LANGUAGE, TOKEN } from "./way";
import { CACHED, KEPT, TWICE, type Way, type Written, waysOf } from "./ways";

/** What a block without tabs calls its language. Any other one is plain text. */
const LANGS: Record<string, string> = {
  ts: "TypeScript",
  tsx: "TypeScript",
  js: "JavaScript",
  vue: "Vue",
  svelte: "Svelte",
  astro: "Astro",
  sh: "Shell",
  json: "JSON",
  sql: "SQL",
  python: "Python",
};
/** Those that hold TypeScript, where `${` opens code. */
const SCRIPT = new Set(["ts", "tsx", "js", "vue", "svelte", "astro"]);
const THEME = "github-dark-default";
let hl: ReturnType<typeof createHighlighter> | null = null;
export const highlighter = () => (hl ??= createHighlighter({ themes: [THEME], langs: Object.keys(LANGS) }));
type Highlighter = Awaited<ReturnType<typeof highlighter>>;

/** The theme's colours, by the class that has each in the styles. Its white is the text's own. */
const INKS: Record<string, string> = {
  "#F0F6FC": "",
  "#FF7B72": "t-k",
  "#A5D6FF": "t-s",
  "#79C0FF": "t-n",
  "#D2A8FF": "t-f",
  "#FFA657": "t-v",
  "#7EE787": "t-key",
  "#9198A1": "t-c",
};
/** The lines of a code, coloured: by shiki, or as the reference does for Apicalypse, which shiki does not know. */
export function inked(h: Highlighter, code: string, lang: string): string[] {
  if (lang === "apicalypse") return code.split("\n").map((line) => ink(line, lang));
  // In JSON what is no key and no value is a bracket or a comma: grey, as in an answer.
  const plain = lang === "json" ? "t-p" : "";
  return h.codeToTokens(code, { lang: lang as "ts", theme: THEME }).tokens.map((line) => {
    let html = "";
    // The theme colours most of ${ids.join(",")} as the text around it. It is code, and has the colours of code.
    let held: string | undefined;
    for (const { content, color = "#F0F6FC" } of line) {
      const cls = INKS[color.toUpperCase()];
      if (cls === undefined) throw new Error(`The docs have no name for the colour ${color} of "${content}"`);
      if (held !== undefined && content[0] !== "}") {
        held += content;
        continue;
      }
      html += ink(held ?? "", "ts") + span(cls || plain, content);
      held = SCRIPT.has(lang) && content.endsWith("${") ? "" : undefined;
    }
    return html + ink(held ?? "", "ts");
  });
}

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
const indentOf = (line = "") => (/^ */.exec(line)?.[0].length ?? 0) + 2;
const esc = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * A block that opens on the path of its file (`// lib/igdb.ts`, `<!-- app.vue -->`) shows it over the code, and
 * copies without it. A page of Astro has its own under the `---` it opens on.
 */
const FILE =
  /^(---\n)?(?:\/\/|#|<!--) ((?:[\w@.[\]()+-]+\/)*[\w@.[\]+-]*\.(?:tsx?|m?js|json|py|env|local|vue|svelte|astro))(?: -->)?\n([\s\S]*)$/;
/** The file a block is, by its path, and its code as it copies. */
export function fileOf(text: string) {
  const [, fence = "", file, code = ""] = FILE.exec(text) ?? [];
  return file ? { file, code: fence + code } : undefined;
}

/** Code as it copies, and as coloured lines with its comments. */
function drawn(h: Highlighter, text: string, lang: string) {
  const { code, notes } = ["ts", "js", "tsx"].includes(lang) ? annotate(text) : { code: text, notes: [] };
  const lines = code.split("\n");
  const html = inked(h, code, lang).map((line, i) => {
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
    return `${up.join("")}<span class="line" style="--in:${lang === "text" ? 0 : own}ch">${cuts(line, lang) || " "}${beside.join("")}\n</span>`;
  });
  return { code, html: `<pre class="code"><code>${html.join("")}</code></pre>` };
}

const COPY = '<button type="button" class="icon-btn cb-copy" aria-label="Copy the code"></button>';
const runs = (demo: string) =>
  `<button type="button" class="btn primary cb-run" data-run="${demo}"><span class="word">Try it</span></button>`;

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

const linkTo = ({ href, text }: typeof TOKEN) => `<a href="${href}">${text}</a>`;
/** Over a code with fetch, what says where its token comes from. */
const token = (code: string) =>
  code.includes("IGDB_TOKEN") ? `<div class="way-to beside">${linkTo(TOKEN)}</div>` : "";
/** In Apicalypse, each request under where it goes, with the number its answer has when there are several. */
const asked = (h: Highlighter, requests: NonNullable<Way["requests"]>) =>
  requests
    .map(({ path, body }, i) => {
      const n = requests.length > 1 ? `<span class="n">${i + 1}</span>` : "";
      const to = `<div class="way-to">${n}<span>POST /${path}</span>${i ? "" : linkTo(LANGUAGE)}</div>`;
      return to + drawn(h, body, "apicalypse").html;
    })
    .join("");

type Framed = {
  /** The demo that Try it runs. */
  demo?: string;
  attributes?: string;
  /** What stands under the code and its answer. */
  after?: string;
};
/** The frame of the reference's own panels. A code with nothing to press but Copy has a lower head. */
const framed = (title: string, body: string, { demo, attributes = "", after = "" }: Framed = {}) =>
  `<div class="panel codeblock"${attributes}><div class="panel-head${demo || title.includes('class="seg"') ? "" : " plain"}">${title}<span class="push"></span>${COPY}${demo ? runs(demo) : ""}</div>${body}${after}</div>`;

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
      return { id: name === "igdb-kit" ? "kit" : name, name, code, body: token(code) + html };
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
  const { file, code: inFile = text } = fileOf(text) ?? {};
  const { code, html } = drawn(h, inFile, l);
  const demo = example(code);
  const of = demo ? DEMOS[demo]?.answer : undefined;
  const answer = demo
    ? `<div class="cb-out" data-out="${demo}"${of && /^\w+$/.test(of) ? ` data-of="${of}"` : ""}></div>`
    : "";
  const after = `${answer}${both ? readings(both) : ""}`;
  const others = file ? [] : waysOf(demo);
  if (!others.length)
    return framed(
      file
        ? `<span class="panel-of mono">${file}</span>`
        : `<span class="panel-of">${l === "apicalypse" ? "Apicalypse" : (LANGS[l] ?? "Text")}</span>`,
      html,
      { demo, attributes: ` data-code="${esc(code)}"`, after },
    );
  const under = CACHED.includes(demo as string) ? twice : "";
  const ways = others.map(({ id, name, code: written, requests, note }) => {
    const own = requests ? { code: written, html: asked(h, requests) } : drawn(h, written, "ts");
    const body = (requests ? "" : token(own.code)) + own.html + under + foot(note);
    return { id, name, code: own.code, body };
  });
  return tabbed([{ id: "kit", name: "igdb-kit", code, body: html + under }, ...ways], {
    demo,
    attributes: KEPT[demo as string]?.apart ? " data-apart" : "",
    after,
  });
}
