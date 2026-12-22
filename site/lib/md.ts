import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { Marked } from "marked";
import { createHighlighter } from "shiki";
import { IX } from "./base";

const PKG = path.join(process.cwd(), "..", "packages", "igdb-kit");
const DOCS = `${PKG}/docs/`;
const README = `${PKG}/README.md`;
const GH = "https://github.com/7IBO/igdb-kit/blob/main/packages/igdb-kit/docs/";

let hl: ReturnType<typeof createHighlighter> | null = null;
const highlighter = () => (hl ??= createHighlighter({ themes: ["github-dark-default"], langs: ["ts", "js", "sh", "json", "sql", "bash", "tsx"] }));

export async function guides() {
  const files = (await readdir(DOCS)).filter((f) => f.endsWith(".md")).sort();
  return Promise.all(
    files.map(async (f) => {
      const text = await readFile(DOCS + f, "utf8");
      return { slug: f.replace(/\.md$/, ""), title: /^# (.+)$/m.exec(text)?.[1] ?? f };
    }),
  );
}

export const guideOrder = ["queries", "finding-games", "linked-data", "display", "languages", "releases", "popularity", "client", "local-copy", "mcp", "conventions"];

/** Markdown to HTML, code highlighted at build, links to other guides kept inside the site. */
export async function render(md: string, base: string) {
  const h = await highlighter();
  const marked = new Marked({
    renderer: {
      code({ text, lang }) {
        const l = ["ts", "js", "sh", "json", "sql", "bash", "tsx"].includes(lang ?? "") ? lang! : "ts";
        return h.codeToHtml(text, { lang: l, theme: "github-dark-default" });
      },
      link({ href, text }) {
        let url = href;
        const m = /^(?:\.\/)?([a-z-]+)\.md(#.*)?$/.exec(href) ?? (href.startsWith(GH) ? /([a-z-]+)\.md(#.*)?$/.exec(href) : null);
        if (m) url = `${base}/guides/${m[1]}/${IX}${m[2] ?? ""}`;
        return `<a href="${url}">${text}</a>`;
      },
      heading({ tokens, text, depth }) {
        const id = text.toLowerCase().replace(/<[^>]+>/g, "").replace(/[^a-z0-9 -]/g, "").trim().replace(/ +/g, "-");
        return `<h${depth} id="${id}">${this.parser.parseInline(tokens)}</h${depth}>`;
      },
    },
  });
  const html = await marked.parse(md);
  // A wide table scrolls inside its own box, never the page.
  return html.replaceAll("<table>", '<div class="tw"><table>').replaceAll("</table>", "</table></div>");
}

/** The sections of a guide, for « On this page »: its second-level headings. */
export function sections(html: string) {
  return [...html.matchAll(/<h2 id="([^"]*)">(.*?)<\/h2>/g)].map((m) => ({ id: m[1], title: m[2].replace(/<[^>]+>/g, "") }));
}

export async function guide(slug: string, base: string) {
  const text = await readFile(`${DOCS}${slug}.md`, "utf8");
  return { html: await render(text, base), markdown: text };
}

export async function changelog(base: string) {
  const text = await readFile(`${PKG}/CHANGELOG.md`, "utf8");
  return { html: await render(text.replace(/^# .+$/m, "# Changelog"), base), markdown: text };
}

export async function start(base: string) {
  const text = await readFile(README, "utf8");
  const from = text.indexOf("## Install");
  const to = text.indexOf("\n## ", text.indexOf("## A quick tour") + 5);
  const body = text.slice(from, to > 0 ? to : undefined);
  const markdown = `# Getting started\n\n${body}`;
  return { html: await render(markdown, base), markdown };
}
