/**
 * Keeps the docs of the version this checkout holds, for those who stay on it:
 * the text of each page, in Markdown, under older/<its minor>. The site draws
 * them as its own (lib/older.ts), so they follow its look, and nothing of this
 * version's code stays with them. `bun run keep` writes them, before the first
 * change that calls for a new minor (CONTRIBUTING.md, Keeping a version's docs).
 */
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { functionPages, operators, topicEntries } from "../lib/functions";
import { grouped, guides } from "../lib/guides";
import { markdownPages } from "../lib/markdown";
import { KIT } from "../lib/schema";
import { mdPath, SITE } from "../lib/site";
import { TOPICS } from "../lib/topics";

/**
 * What is about the library. IGDB has one live version, so the reference stays
 * the latest docs' alone, as do the changelog and the legal pages; and the
 * comparison names other packages, whose figures are run again with each version.
 */
const kept = (page: string) => /^\/(?:$|guides\b|functions\b)/.test(page) && page !== "/guides/compared";

const out = path.join(process.argv[2] ?? "older", KIT.version.split(".").slice(0, 2).join("."));
const all = await markdownPages();
/** Each page by the address its copies are given: https://…/guides/queries.md. */
const byCopy = new Map(all.map((p) => [`${SITE}${mdPath(p.path)}`, p.path]));

/** A page's text with the site's own links, less what only its copies or the latest docs show. */
const own = (md: string) =>
  md
    .replace(/^> From the docs of igdb-kit.*\n\n/m, "")
    .replace(/^<!--.*-->\n\n/gm, "")
    .replace(/\]\(([^)#\s]+)(#[^)\s]*)?\)/g, (_, href: string, part = "") => {
      const page = byCopy.get(href) ?? (href.startsWith(SITE) ? href.slice(SITE.length) : href);
      return `](${page}${part})`;
    });
/** The list of the guides, less the line of one that is not kept. */
const listed = (md: string) =>
  md.replace(/^- \[.*\]\((\/guides\/[\w-]+)\).*\n/gm, (l, to) => (kept(to) ? l : ""));

for (const page of all.filter((p) => kept(p.path))) {
  const file = path.join(out, mdPath(page.path));
  await mkdir(path.dirname(file), { recursive: true });
  const text = own(await page.text());
  await writeFile(file, page.path === "/guides" ? listed(text) : text);
}

const index = {
  version: KIT.version,
  commit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  guides: grouped(await guides()).map((g) => ({
    label: g.label,
    pages: g.guides.filter((x) => kept(x.path)).map((x) => ({ path: x.path, title: x.title, lead: x.lead })),
  })),
  functions: await Promise.all(
    TOPICS.map(async (g) => ({
      label: g.label,
      pages: await Promise.all(
        g.topics.map(async (t) => ({
          path: `/functions/${t.slug}`,
          title: t.title,
          lead: t.lead,
          entries: await topicEntries(t),
          // releaseDateFields() is told under releaseDate().
          helpers: t.items.flatMap((i) => i.split(" ").slice(1)),
        })),
      ),
    })),
  ),
  operators: [...(await operators()).values()],
  // Where a name of a text leads: `releaseDate(…)` to its page, `gte()` to the table of its kind.
  names: Object.fromEntries(await functionPages()),
};
await writeFile(path.join(out, "index.json"), `${JSON.stringify(index, null, 2)}\n`);
console.log(`${out}: the docs of ${KIT.version}`);
