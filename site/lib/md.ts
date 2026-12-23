import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { Marked } from "marked";
import { createHighlighter } from "shiki";
import { breaks } from "./breaks";
import { DEMOS, demoFor } from "./demos";
import { EXAMPLES } from "./examples.gen";
import { functionPages, type Guide, topicText } from "./functions";
import { BROUGHT, CHANGELOG_FILE, releaseDates } from "./releases";
import { allEndpoints } from "./schema";
import { constants } from "./written";

const PKG = path.join(process.cwd(), "..", "packages", "igdb-kit");
export const DOCS = `${PKG}/docs/`;
const README = `${PKG}/README.md`;
const GH = "https://github.com/7IBO/igdb-kit/blob/main/packages/igdb-kit/docs/";

let hl: ReturnType<typeof createHighlighter> | null = null;
const highlighter = () =>
  (hl ??= createHighlighter({
    themes: ["github-dark-default"],
    langs: ["ts", "js", "sh", "json", "sql", "bash", "tsx"],
  }));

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
  const where = await taught();
  const [page, markdown] = await Promise.all([topicText(slug, true, where), topicText(slug, false, where)]);
  // Their examples run too, each its own: a demo of the guides would answer another call.
  const runs = new Map(
    Object.entries(EXAMPLES).map(([key, e]) => [annotate(e.code.trim()).code, `fn-${key}`]),
  );
  return { html: await render(page, { names: true, example: (code) => runs.get(code.trim()) }), markdown };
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
const noteHtml = (n: CodeNote) => {
  const value = /^\s*(?:[{["'`]|-?\d+$|null$|true$|false$)/.test(n.text);
  const text = esc(n.text).replace(/`([^`]+)`/g, "<code>$1</code>");
  return `<span class="cn${value ? " cn-v" : ""}">${text}</span>`;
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

/** Markdown to HTML, code highlighted at build, links to other guides kept inside the site. */
export async function render(md: string, { names = false, example = demoFor } = {}) {
  const h = await highlighter();
  const pages = await functionPages();
  const enums = await enumTables();
  let inLink = false;
  const marked = new Marked({
    renderer: {
      code({ text, lang }) {
        const l = ["ts", "js", "sh", "json", "sql", "bash", "tsx"].includes(lang ?? "") ? lang! : "ts";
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
                `<span class="line cn-up" style="--in:${indentOf(lines[i]) - 2}ch">${noteHtml(x)}</span>`,
            );
          const beside = mine.filter((x) => !x.above).map(noteHtml);
          return `${up.join("")}<span class="line" style="--in:${indentOf(lines[i])}ch">${atDots(inner) || " "}${beside.join("")}</span>`;
        });
        const name = {
          ts: "TypeScript",
          tsx: "TypeScript",
          js: "JavaScript",
          sh: "Shell",
          bash: "Shell",
          json: "JSON",
          sql: "SQL",
        }[l];
        // An example the docs can run gets Try it, and a place for its answer.
        const demo = example(code);
        const run = demo ? `<button type="button" class="cb-run" data-run="${demo}">Try it</button>` : "";
        const part = demo ? DEMOS[demo]?.part : undefined;
        const out = demo
          ? `<div class="cb-out" data-out="${demo}"${part ? ` data-part="${part}"` : ""}></div>`
          : "";
        return `<div class="codeblock" data-code="${esc(code)}"><div class="cb-head"><span>${name}</span><span class="cb-tools">${run}<button type="button" class="cb-copy" aria-label="Copy the code">Copy</button></span></div>${html}${out}</div>`;
      },
      codespan({ text: raw }) {
        // Inline code is text: <img src> or QueryOf<"x"> must show, not render.
        const text = raw
          .replace(/&(?![#\w]+;)/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
        const whole = !text.includes(" ") && text.length <= 30;
        const nb = whole ? ' class="nb"' : "";
        const shown = whole ? text : breaks(text).join("<wbr>");
        // releaseDate(…), .withCount(), igdb.batch(…), g.mainGames(): its page.
        const m = /^(?:\.|g\.|igdb\.(?:(?!webhooks)\w+\.)?)?((?:webhooks\.)?\w+)\(/.exec(text);
        const page = m ? pages.get(m[1]) : undefined;
        if (!inLink && page) return `<a class="fn" href="${page}"><code${nb}>${shown}</code></a>`;
        const [, name = "", key] = /^([A-Z]\w+)(?:\.(\w+))?$/.exec(text) ?? [];
        const table = enums.get(name);
        if (!inLink && table)
          return `<a class="fn" href="${key ? `/reference/${table}#const-${key}` : `/reference/enums#${name}`}"><code${nb}>${shown}</code></a>`;
        // An endpoint named alone, as in `games` or `release_dates`, opens its
        // reference; inside a link it stays plain.
        if (!inLink && allEndpoints.includes(text))
          return `<a class="fn" href="/reference/${text}"><code${nb}>${text}</code></a>`;
        return `<code${nb}>${shown}</code>`;
      },
      link({ href, tokens }) {
        inLink = true;
        const text = this.parser.parseInline(tokens);
        inLink = false;
        let url = href;
        const m =
          /^(?:\.\/)?([a-z-]+)\.md(#.*)?$/.exec(href) ??
          (href.startsWith(GH) ? /([a-z-]+)\.md(#.*)?$/.exec(href) : null);
        if (m) url = `/guides/${m[1]}${m[2] ?? ""}`;
        // A link that leaves the site says so with an arrow and opens apart.
        if (/^https?:\/\//.test(url))
          return `<a class="ext" href="${url}" target="_blank" rel="noreferrer">${text}<span class="sr"> (opens in a new tab)</span></a>`;
        return `<a href="${url}">${text}</a>`;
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
        return `<h${depth} id="${id}"${fn ? ' class="mono"' : ""}>${this.parser.parseInline(tokens)}</h${depth}>`;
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
    /<li><strong>(<a class="fn" href="\/functions\/[^"]*#(\w+)">(?:(?!<\/strong>)[\s\S])*)<\/strong>/g,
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

export async function guide(slug: string) {
  const text = await readFile(`${DOCS}${slug}.md`, "utf8");
  return { html: await render(text), markdown: text };
}

const day = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** What a changeset writes over the changes that break code: under 1.0 they come in a minor version. */
const BREAKS = /\bBreaking(?: changes?)?(?:, in types only)?:/;

/**
 * The changelog as a reader wants it: dated versions, what was added and what
 * was fixed, no changeset ids. Its menu has a line for each minor version, its
 * patches with it, and what it brought. The versions that break code are named
 * once, above: four yellow words in the menu hid the numbers (23/12).
 */
export async function changelog() {
  const raw = await readFile(CHANGELOG_FILE, "utf8");
  const dates = await releaseDates();
  const versions = raw
    .split(/^## (?=\d)/m)
    .slice(1)
    .map((text) => ({ version: text.slice(0, text.search(/\s/)), breaks: BREAKS.test(text) }));
  const minors = Map.groupBy(versions, (x) => x.version.split(".").slice(0, 2).join("."));
  const broke = [...minors].flatMap(([minor, all]) => {
    const at = all.find((x) => x.breaks);
    return at ? [`[${minor}](#v${at.version})`] : [];
  });
  const intro = `Breaking changes came in ${new Intl.ListFormat("en-GB").format(broke)}. Before 1.0, they come in a minor version, never in a patch.`;
  const text = raw
    .replace(/^# .+$/m, broke.length ? `# Changelog\n\n${intro}` : "# Changelog")
    .replace(/^## (\d+\.\d+\.\d+)$/gm, (_, v) => {
      const breaks = versions.some((x) => x.version === v && x.breaks);
      const said = [
        dates[v] && day.format(new Date(dates[v])),
        breaks && '<b class="breaks">Breaking changes</b>',
      ].filter(Boolean);
      return `## ${v}${said.length ? ` <span class="date">${said.join("")}</span>` : ""}`;
    })
    .replace(/^### Major Changes$/gm, '<p class="kind">Breaking</p>')
    .replace(/^### Minor Changes$/gm, '<p class="kind">New</p>')
    .replace(/^### Patch Changes$/gm, '<p class="kind">Fixes and small changes</p>')
    .replace(/^- [0-9a-f]{7}: /gm, "- ");
  const toc = [...minors].map(([minor, all]) => ({
    id: `v${all[0]?.version ?? minor}`,
    lead: minor,
    title: BROUGHT[minor] ?? "",
    covers: all.map((x) => `v${x.version}`),
  }));
  return { html: await render(text), markdown: text, toc };
}

export async function start() {
  const text = await readFile(README, "utf8");
  const from = text.indexOf("## Install");
  const to = text.indexOf("\n## ", text.indexOf("## A quick tour") + 5);
  const body = text.slice(from, to > 0 ? to : undefined);
  const markdown = `# Getting started\n\n${body}`;
  return { html: await render(markdown), markdown };
}

/** One sentence of Markdown, for a line of a list. */
export const inline = async (md: string) => (await render(md)).replace(/^<p>|<\/p>\s*$/g, "");
