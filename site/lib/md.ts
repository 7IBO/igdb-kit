import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { Marked, type Token, type Tokens } from "marked";
import { createHighlighter } from "shiki";
import { breaks } from "./breaks";
import { DEMOS, demoFor } from "./demos";
import { EXAMPLES } from "./examples.gen";
import { functionPages, type Guide, topicText } from "./functions";
import { allEndpoints } from "./schema";
import { SITE } from "./site";
import { constants } from "./written";

const PKG = path.join(process.cwd(), "..", "packages", "igdb-kit");
export const DOCS = `${PKG}/docs/`;
const README = `${PKG}/README.md`;
const GH = "https://github.com/7IBO/igdb-kit/blob/main/packages/igdb-kit/docs/";

let hl: ReturnType<typeof createHighlighter> | null = null;
/** What the box of a code block calls its language. Any other one is plain text. */
const LANGS: Record<string, string> = {
  ts: "TypeScript",
  tsx: "TypeScript",
  js: "JavaScript",
  sh: "Shell",
  json: "JSON",
  sql: "SQL",
  python: "Python",
};
const highlighter = () =>
  (hl ??= createHighlighter({ themes: ["github-dark-default"], langs: Object.keys(LANGS) }));

export async function guides() {
  const files = (await readdir(DOCS)).filter((f) => f.endsWith(".md")).sort();
  return Promise.all(
    files.map(async (f) => {
      const text = await readFile(DOCS + f, "utf8");
      // Its second-level headings, for the search: code fences hold none.
      const heads = [...text.replace(/```[\s\S]*?```/g, "").matchAll(/^## (.+)$/gm)].map((m) => {
        const t = m[1].replace(/`/g, "").trim();
        return { title: t, id: slugOf(t) };
      });
      return { slug: f.replace(/\.md$/, ""), title: /^# (.+)$/m.exec(text)?.[1] ?? f, heads };
    }),
  );
}

/** A heading's anchor, as GitHub writes it: lower case, words joined by "-". */
export const slugOf = (t: string) =>
  t
    .toLowerCase()
    .replace(/[^a-z0-9_ -]/g, "")
    .trim()
    .replace(/ +/g, "-");

export const guideOrder = [
  "compared",
  "raw-api",
  "migrating",
  "queries",
  "finding-games",
  "linked-data",
  "display",
  "languages",
  "releases",
  "popularity",
  "client",
  "local-copy",
  "mcp",
  "conventions",
];

// Where each function of the package is described: the guide and the list
// item that opens on it in bold (- **`releaseDate(game, …)`** returns …).
let fnIndex: Promise<Map<string, string>> | null = null;
function functions() {
  fnIndex ??= (async () => {
    const map = new Map<string, string>();
    for (const f of (await readdir(DOCS)).filter((x) => x.endsWith(".md"))) {
      const text = await readFile(DOCS + f, "utf8");
      for (const m of text.matchAll(/^\s*- \*\*`(\w+)\(/gm))
        if (!map.has(m[1])) map.set(m[1], f.replace(/\.md$/, ""));
    }
    return map;
  })();
  return fnIndex;
}

/** Where the guides teach each function: its own item, else the section that has its name. And each section, by its address. */
export async function taught() {
  const out = new Map<string, Guide>();
  const all = (await guides()).toSorted((a, b) => guideOrder.indexOf(a.slug) - guideOrder.indexOf(b.slug));
  const title = new Map(all.map((g) => [g.slug, g.title]));
  for (const [name, slug] of await functions())
    out.set(name, { slug, title: title.get(slug) ?? slug, id: `fn-${name}` });
  for (const g of all)
    for (const h of g.heads)
      for (const m of h.title.matchAll(/(\w+)\(\)/g))
        if (!out.has(m[1])) out.set(m[1], { slug: g.slug, title: g.title, id: h.id });
  for (const g of all) {
    out.set(`/guides/${g.slug}`, { slug: g.slug, title: g.title, id: "" });
    for (const h of g.heads) out.set(`/guides/${g.slug}#${h.id}`, { slug: g.slug, ...h });
  }
  return out;
}

/** A page of functions, from the comments of igdb-kit's code. */
export async function functionTopic(slug: string) {
  const page = await topicText(slug, true, await taught());
  // Their examples run too, each its own: a demo of the guides would answer another call.
  const runs = new Map(
    Object.entries(EXAMPLES).map(([key, e]) => [annotate(e.code.trim()).code, `fn-${key}`]),
  );
  return render(page, { at: `/functions/${slug}`, names: true, example: (code) => runs.get(code.trim()) });
}

/** The enums' names and their tables, so that `Platform.PlayStation5` in a text opens on its value. */
let enumIndex: Promise<Map<string, string>> | null = null;
const enumTables = () =>
  (enumIndex ??= constants().then((all) => new Map(Object.entries(all).map(([t, c]) => [c.name, t]))));

type CodeNote = { line: number; text: string; above: boolean };

/**
 * A comment leaves the code and is set beside it in the text's own face:
 * at the end of its line when there is room, else under it. Numbered
 * bubbles held them until 23/12: nine of them to open, one by one, to learn
 * what nine lines return. The code still copies as it runs, without them.
 */
function annotate(code: string) {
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
  const text = esc(n.text).replace(/`([^`]+)`/g, "<code>$1</code>");
  // The // is there for who reads the page without its styles, an assistant or a reader mode.
  return `<span class="cn${value ? " cn-v" : ""}"><span class="cn-s">${before}// </span>${text}</span>`;
};
// On a phone a long line goes on under itself, two characters in, and a call
// breaks before a dot: "norma" ended one line and "lly" began the next (23/12).
const indentOf = (line = "") => (/^ */.exec(line)?.[0].length ?? 0) + 2;
const atDots = (html: string) =>
  html.replace(
    />([^<"'`]*)</g,
    (_, t: string) => `>${t.replace(/(?<=[\w)\]])\.(?=[A-Za-z_]|$)/g, "<wbr>.").replace(/^\./, "<wbr>.")}<`,
  );
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

type Code = Extract<Token, { type: "codespan" }> & { plain?: boolean; defined?: boolean };
/**
 * Four names in a row or more are a list to read, not places to go: they keep
 * no link. A sentence that named 23 tables was a wall of blue (23/12).
 */
function plainLists(of: Token[]) {
  let run: Code[] = [];
  const end = () => {
    if (run.length > 3) for (const c of run) c.plain = true;
    run = [];
  };
  for (const t of of) {
    if (t.type === "codespan") run.push(t as Code);
    else if (!/^,?\s*(?:and|or)?\s*$/.test(t.raw)) end();
  }
  end();
}
/** One call and nothing around it: `releaseDate(game, { locale })`. A line of code that calls three is no name. */
const CALL = /^(?:\.|g\.|igdb\.(?:(?!webhooks)\w+\.)?)?((?:webhooks\.)?\w+)\([^()]*\)$/;

type Rendering = {
  /** The page's address: its text sends nobody to the part they are reading. */
  at?: string;
  /** Headings that name a function keep its capitals in their address. */
  names?: boolean;
  /** The demo that runs an example. */
  example?: (code: string) => string | undefined;
  /** Links the endpoints named by one word too: `platforms` is a field or an option in most texts. */
  endpoints?: boolean;
};

/** Markdown to HTML, code highlighted at build, links to other guides kept inside the site. */
export async function render(
  md: string,
  { at = "", names = false, example = demoFor, endpoints = false }: Rendering = {},
) {
  const h = await highlighter();
  const pages = await functionPages();
  const enums = await enumTables();
  let inLink = false;
  // A name leads to its page once in each part, where it comes first: guides
  // counted 852 links, up to 38 in a paragraph (23/12).
  let led = new Set<string>();
  const once = (href: string, code: string) => {
    if (inLink || led.has(href)) return code;
    led.add(href);
    return `<a class="fn" href="${href}">${code}</a>`;
  };
  const marked = new Marked({
    walkTokens(token) {
      if (token.type === "table")
        for (const c of [...token.header, ...token.rows.flat()]) plainLists(c.tokens);
      else if ("tokens" in token && token.tokens) plainLists(token.tokens);
      // An item that opens on a name in bold is its definition, wherever the part named it before.
      if (token.type === "list_item") {
        const [first] = (token.tokens?.[0] as Tokens.Text | undefined)?.tokens ?? [];
        if (first?.type === "strong") for (const c of first.tokens ?? []) (c as Code).defined = true;
      }
    },
    renderer: {
      code({ text, lang }) {
        const l = lang && LANGS[lang] ? lang : "text";
        const { code, notes } = ["ts", "js", "tsx"].includes(l) ? annotate(text) : { code: text, notes: [] };
        const lines = code.split("\n");
        let html = h.codeToHtml(code, { lang: l, theme: "github-dark-default" });
        let i = -1;
        html = html.replace(/<span class="line">([\s\S]*?)<\/span>(?:\n|(?=<\/code>))/g, (_, inner) => {
          i++;
          const mine = notes.filter((x) => x.line === i);
          // A line of its own, over the code and at its indent.
          const up = mine
            .filter((x) => x.above)
            .map(
              (x) =>
                `<span class="line cn-up" style="--in:${indentOf(lines[i]) - 2}ch">${noteHtml(x, " ".repeat(indentOf(lines[i]) - 2))}\n</span>`,
            );
          const beside = mine.filter((x) => !x.above).map((x) => noteHtml(x, " "));
          // Each line ends on a real line break: without one, a page read as text gave the code on a single line.
          return `${up.join("")}<span class="line" style="--in:${l === "text" ? 0 : indentOf(lines[i])}ch">${atDots(inner) || " "}${beside.join("")}\n</span>`;
        });
        // An example the docs can run gets Try it, and a place for its answer.
        const demo = example(code);
        const run = demo ? `<button type="button" class="cb-run" data-run="${demo}">Try it</button>` : "";
        const part = demo ? DEMOS[demo]?.part : undefined;
        const out = demo
          ? `<div class="cb-out" data-out="${demo}"${part ? ` data-part="${part}"` : ""}></div>`
          : "";
        return `<div class="codeblock" data-code="${esc(code)}"><div class="cb-head"><span>${LANGS[l] ?? "Text"}</span><span class="cb-tools">${run}<button type="button" class="cb-copy" aria-label="Copy the code">Copy</button></span></div>${html}${out}</div>`;
      },
      codespan({ text: raw, plain, defined }: Code) {
        // Inline code is text: <img src> or QueryOf<"x"> must show, not render.
        const text = raw
          .replace(/&(?![#\w]+;)/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
        const whole = !text.includes(" ") && text.length <= 30;
        const nb = whole ? ' class="nb"' : "";
        const shown = `<code${nb}>${whole ? text : breaks(text).join("<wbr>")}</code>`;
        if (plain) return shown;
        // releaseDate(…), .withCount(), igdb.batch(…), g.mainGames(): its page.
        const page = pages.get(CALL.exec(text)?.[1] ?? "");
        if (page && defined) {
          led.add(page);
          return `<a data-def class="fn" href="${page}">${shown}</a>`;
        }
        if (page) return once(page, shown);
        const [, name = "", key] = /^([A-Z]\w+)(?:\.(\w+))?$/.exec(text) ?? [];
        const table = enums.get(name);
        if (table) return once(`/reference/${table}#${key ?? "enum"}`, shown);
        // An endpoint named alone, as `release_dates`, opens its reference.
        // One word is more often the field or the option of that name: the
        // option `regions`, where Europe is 1, opened the table where it is 4.
        if (allEndpoints.includes(text) && (endpoints || text.includes("_")))
          return once(`/reference/${text}`, shown);
        return shown;
      },
      link({ href, tokens }) {
        inLink = true;
        const text = this.parser.parseInline(tokens);
        inLink = false;
        // The guides give the site's own address where GitHub has no such page.
        let url = href.startsWith(SITE) ? href.slice(SITE.length) || "/" : href.replace(/^\.\.\//, "/");
        const m =
          /^(?:\.\/)?([a-z-]+)\.md(#.*)?$/.exec(href) ??
          (href.startsWith(GH) ? /([a-z-]+)\.md(#.*)?$/.exec(href) : null);
        if (m) url = `/guides/${m[1]}${m[2] ?? ""}`;
        led.add(url);
        // A link that leaves the site, or opens a file of text, says so with an arrow and opens apart.
        if (/^https?:\/\/|^\/[^#]*\.\w+$/.test(url))
          return `<a class="ext" href="${url}" target="_blank" rel="noreferrer">${text}<span class="sr"> (opens in a new tab)</span></a>`;
        // A name of code alone looks like the links set on such names.
        const code = tokens.length === 1 && tokens[0]?.type === "codespan";
        return `<a href="${url}"${code ? ' class="fn"' : ""}>${text}</a>`;
      },
      heading({ tokens, text, depth }) {
        const plain = text
          .replace(/<span class="date">.*?<\/span>/, "")
          .replace(/<[^>]+>/g, "")
          .trim();
        // A version keeps its dots, as on npm and GitHub: #v0.5.0, not #050.
        // A function keeps its capitals on the pages of functions.
        const fn = names && /^(\w+)\(\)$|^([A-Z]\w*[A-Z_]\w*|[a-z]\w*)$/.exec(plain);
        const id = /^\d+\.\d+\.\d+$/.test(plain) ? `v${plain}` : fn ? (fn[1] ?? fn[2]) : slugOf(plain);
        led = new Set([`${at}#${id}`]);
        // The page's own title takes none: the page Companies holds the function companies().
        const anchor = depth === 1 ? "" : ` id="${id}"`;
        return `<h${depth}${anchor}${fn ? ' class="mono"' : ""}>${this.parser.parseInline(tokens)}</h${depth}>`;
      },
    },
  });
  let html = await marked.parse(md);
  // A signature takes the colours of the examples under it. Alone it is no
  // TypeScript: read as a function's first line, its names and types are told apart.
  html = html.replace(/(<p class="call"><code>)([^<]*)(?=<\/code>)/g, (_, open: string, call: string) => {
    const said = call.replace(/&lt;/g, "<").replace(/&amp;/g, "&");
    const line = h.codeToHtml(`function ${said}`, { lang: "ts", theme: "github-dark-default" });
    const inner = /<span class="line">([\s\S]*)<\/span><\/code>/.exec(line)?.[1] ?? call;
    return open + inner.replace(/^<span[^>]*>function<\/span>(<span[^>]*>) /, "$1");
  });
  // A list item that opens on a function in bold is its definition: the
  // signature on a line of its own, the text under it, an anchor to link to.
  // "**`developedBy()` and `publishedBy()`**" defines both, anchored on the first.
  html = html.replace(
    /<li><strong>(<a data-def class="fn" href="\/functions\/[^"]*#(\w+)">(?:(?!<\/strong>)[\s\S])*)<\/strong>/g,
    (_, head: string, name: string) => `<li class="def" id="fn-${name}"><span class="sig">${head}</span>`,
  );
  // A wide table scrolls inside its own box, never the page.
  // On a phone each row stacks, every cell under its column's name.
  html = html.replace(/<table>([\s\S]*?)<\/table>/g, (t) => {
    const heads = [...t.matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => m[1].replace(/<[^>]+>/g, ""));
    return t.replace(/<tr>([\s\S]*?)<\/tr>/g, (row) => {
      let i = 0;
      return row.replace(/<td([^>]*)>/g, (_, a) => `<td${a} data-label="${heads[i++] ?? ""}">`);
    });
  });
  return html.replaceAll("<table>", '<div class="tw"><table>').replaceAll("</table>", "</table></div>");
}

/** The sections of a guide, for « On this page »: its second-level headings. */
export function sections(html: string) {
  return [...html.matchAll(/<h2 id="([^"]*)"[^>]*>(.*?)<\/h2>/g)].map((m) => ({
    id: m[1],
    title: m[2]
      .replace(/<span class="date">.*?<\/span>/, "")
      .replace(/<[^>]+>/g, "")
      .trim(),
  }));
}

export const guideText = (slug: string) => readFile(`${DOCS}${slug}.md`, "utf8");
export const guide = async (slug: string) =>
  render(await guideText(slug), { at: `/guides/${slug}`, endpoints: slug === "raw-api" });

/** The home page: the README's install and tour. */
export async function startText() {
  const text = await readFile(README, "utf8");
  const from = text.indexOf("## Install");
  const to = text.indexOf("\n## ", text.indexOf("## A quick tour") + 5);
  return `# Getting started\n\n${text.slice(from, to > 0 ? to : undefined)}`;
}

/** One sentence of Markdown, for a line of a list. */
export const inline = async (md: string) => (await render(md)).replace(/^<p>|<\/p>\s*$/g, "");
