/**
 * Keeps the docs of the version this checkout holds, for those who stay on it:
 * the text of each page, in Markdown, under older/<its minor>. The site draws
 * them as its own (lib/older.ts), so they follow its look, and nothing of this
 * version's code stays with them. When to run it, and on which commit:
 * CONTRIBUTING.md, Keeping a version's docs.
 *
 *   bun scripts/keep-docs.ts [folder] [--unreleased]
 */
import { execFileSync } from "node:child_process";
import { mkdir, readdir, writeFile } from "node:fs/promises";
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

const args = process.argv.slice(2);
const [folder = "older"] = args.filter((a) => !a.startsWith("--"));
const pending = (await readdir("../.changeset")).filter((f) => f.endsWith(".md") && f !== "README.md");
// A test keeps them all the same, to know that the script works.
if (pending.length && !args.includes("--unreleased")) {
  console.error(
    `This checkout holds changes that are not out (${pending[0]}…): its docs tell of them. Keep those of the commit online, which https://igdb-kit.7ibo.dev/api/health says.`,
  );
  process.exit(1);
}

const minor = KIT.version.split(".").slice(0, 2).join(".");
const out = path.join(folder, minor);
const all = await markdownPages();
/** Each page by the address its copies are given: https://…/guides/queries.md. */
const byCopy = new Map(all.map((p) => [`${SITE}${mdPath(p.path)}`, p.path]));

/** The commands that install or run the package, for this version: without its number they take the latest. */
const pinned = (text: string) =>
  text
    .replace(
      /\b((?:npm (?:install|i)|(?:bun|pnpm|yarn) add|npx|bunx|(?:pnpm|yarn) dlx)(?: -\S+)*) igdb-kit(?![\w@/-])/g,
      `$1 igdb-kit@${minor}`,
    )
    // The same in the settings of an assistant.
    .replace(/"igdb-kit", "mcp"/g, `"igdb-kit@${minor}", "mcp"`);
/** A page's text with the site's own links, less what only its copies or the latest docs show. */
const own = (md: string) =>
  pinned(md)
    .replace(/^> From the docs of igdb-kit.*\n\n/m, "")
    .replace(/^<!--.*-->\n\n/gm, "")
    .replace(/(\.md`?)?\]\(([^)#\s]+)(#[^)\s]*)?\)/g, (_, named = "", href: string, part = "") => {
      const file = href.startsWith(SITE) ? href.slice(SITE.length) : href;
      // Given as a file, "guides/releases.md" stays one.
      return `${named}](${(named ? undefined : byCopy.get(href)) ?? file}${part})`;
    })
    // There is one of each, and it is the latest docs'.
    .replace(/\[(llms(?:-full)?\.txt)\]\(\/\1\)/g, "$& of the latest docs");
/** The list of the guides, less the line of one that is not kept. */
const listed = (md: string) =>
  md.replace(/^- \[.*\]\((\/guides\/[\w-]+)\).*\n/gm, (l, to) => (kept(to) ? l : ""));

for (const page of all.filter((p) => kept(p.path))) {
  const file = path.join(out, mdPath(page.path));
  await mkdir(path.dirname(file), { recursive: true });
  const text = own(await page.text());
  await writeFile(file, page.path === "/guides" ? listed(text) : text);
}

const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const index = {
  version: KIT.version,
  commit,
  guides: grouped(await guides()).map((g) => ({
    label: g.label,
    pages: g.guides
      .filter((x) => kept(x.path))
      .map((x) => ({ path: x.path, title: x.title, lead: pinned(x.lead) })),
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
console.log(`${out}: the docs of ${KIT.version}, as commit ${commit.slice(0, 7)} has them`);
