// The guides: every file of packages/igdb-kit/docs, grouped as in the side
// menu. A file keeps its name, which is its address; its title is its h1, and
// what it holds is its line of llms.txt.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Taught } from "./function-text";

const PKG = path.join(process.cwd(), "..", "packages", "igdb-kit");
export const DOCS = `${PKG}/docs/`;
/** A file of the package beside docs/: llms.txt, igdb.md, functions.md. */
export const packageFile = (name: string) => readFile(`${PKG}/${name}`, "utf8");

/** By what a reader came to do. A new guide takes its place here: lib/seo.test.ts asks for it. */
const GROUPS = [
  { label: "Start", slugs: ["getting-started", "compared", "migrating", "mcp"] },
  { label: "In your app", slugs: ["nextjs", "frameworks", "typescript"] },
  {
    label: "Build",
    slugs: ["display", "finding-games", "playstation", "releases", "popularity", "languages"],
  },
  { label: "Data", slugs: ["queries", "linked-data", "local-copy"] },
  { label: "Run", slugs: ["client", "production", "conventions"] },
  { label: "IGDB's API", slugs: ["raw-api", "apicalypse"] },
];
export const guideOrder = GROUPS.flatMap((g) => g.slugs);

const HOME = "getting-started";
/** Getting started is the home page, every other guide is under /guides. */
export const guidePath = (slug: string) => (slug === HOME ? "/" : `/guides/${slug}`);

export type Guide = {
  slug: string;
  path: string;
  title: string;
  /** What it holds, in a line of Markdown. */
  lead: string;
  heads: { title: string; id: string }[];
};

/** A heading's anchor, as GitHub writes it: lower case, words joined by "-". */
export const slugOf = (t: string) =>
  t
    .toLowerCase()
    .replace(/[^a-z0-9_ -]/g, "")
    .trim()
    .replace(/ +/g, "-");

/** A guide's second-level headings, for the search: its code holds none. */
export const headsOf = (text: string) =>
  [...text.replace(/```[\s\S]*?```/g, "").matchAll(/^## (.+)$/gm)].map(([, h = ""]) => {
    const title = h.replace(/`/g, "").trim();
    return { title, id: slugOf(title) };
  });

export const guideFile = (slug: string) => `${DOCS}${slug}.md`;
export const guideText = (slug: string) => readFile(guideFile(slug), "utf8");

/** Every guide, in the order of the menu. */
export async function guides(): Promise<Guide[]> {
  const llms = await packageFile("llms.txt");
  const files = (await readdir(DOCS)).filter((f) => f.endsWith(".md")).map((f) => f.replace(/\.md$/, ""));
  const all = await Promise.all(
    files.map(async (slug) => {
      const text = await guideText(slug);
      const title = /^# (.+)$/m.exec(text)?.[1] ?? slug;
      const lead = new RegExp(`\\]\\(docs/${slug}\\.md\\): (.+)$`, "m").exec(llms)?.[1] ?? "";
      return { slug, path: guidePath(slug), title, lead, heads: headsOf(text) };
    }),
  );
  return all.sort((a, b) => guideOrder.indexOf(a.slug) - guideOrder.indexOf(b.slug));
}

/** The guides of the menu, group by group. */
export const grouped = <G extends { slug: string }>(all: G[]) =>
  GROUPS.map((g) => ({ label: g.label, guides: all.filter((x) => g.slugs.includes(x.slug)) }));

/**
 * Where the guides teach each function: the list item that opens on it in bold
 * (- **`releaseDate(game, …)`** returns …), else the section that has its name.
 * And each guide and each section, by its address.
 */
export async function taught() {
  const out = new Map<string, Taught>();
  const all = await guides();
  for (const g of all)
    for (const [, name = ""] of (await guideText(g.slug)).matchAll(/^\s*- \*\*`(\w+)\(/gm))
      if (!out.has(name)) out.set(name, { title: g.title, href: `${g.path}#fn-${name}` });
  for (const g of all)
    for (const h of g.heads)
      for (const [, name = ""] of h.title.matchAll(/(\w+)\(\)/g))
        if (!out.has(name)) out.set(name, { title: g.title, href: `${g.path}#${h.id}` });
  for (const g of all) {
    out.set(g.path, { title: g.title, href: g.path });
    for (const h of g.heads) out.set(`${g.path}#${h.id}`, { title: h.title, href: `${g.path}#${h.id}` });
  }
  return out;
}
