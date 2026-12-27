// The docs of the versions before this one, for those who stay on one. scripts/keep-docs.ts wrote
// them under older/: the text of each page in Markdown, the menus, and where each function is told.
// The site draws them as its own.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { type Guide, guides, headsOf } from "./guides";
import { KIT } from "./schema";
import { mdPath } from "./site";
import { allTopics } from "./topics";
import type { Version } from "./versions";

const OLDER = path.join(process.cwd(), "older");

type Line = { path: string; title: string; lead: string };
type Entry = { id: string; title: string; code: boolean; text: string };
/** A page of functions: what it tells, and the lists of fields told under a function. */
type Topic = Line & { entries: Entry[]; helpers: string[] };
type Operator = { title: string; href: string; in: string; text: string };
type Index = {
  version: string;
  guides: { label: string; pages: Line[] }[];
  functions: { label: string; pages: Topic[] }[];
  operators: Operator[];
  names: Record<string, string>;
};

/** A page by its address on the site, with its text in Markdown. */
export type OlderPage = Line & { text: string };
export type Older = {
  /** The last version they are for, 0.13.1, and the one their addresses say, 0.13. */
  version: string;
  minor: string;
  /** What those start with: /v0.13. */
  base: string;
  guides: { label: string; guides: Guide[] }[];
  functions: { label: string; topics: Topic[] }[];
  operators: Operator[];
  /** Where each function is told. */
  names: Map<string, string>;
  pages: Map<string, OlderPage>;
};

export const minorOf = (version: string) => version.split(".").slice(0, 2).join(".");

/** The docs kept in a folder: older/0.13. */
export async function readOlder(folder: string): Promise<Older> {
  const index = JSON.parse(await readFile(path.join(folder, "index.json"), "utf8")) as Index;
  const minor = minorOf(index.version);
  const base = `/v${minor}`;
  const at = <T extends { path: string }>(page: T) => ({
    ...page,
    path: page.path === "/" ? base : base + page.path,
  });
  const own: Line[] = [
    ...index.guides.flatMap((g) => g.pages),
    ...index.functions.flatMap((g) => g.pages),
    { path: "/guides", title: "Guides", lead: `Every guide of igdb-kit ${minor}.` },
    { path: "/functions", title: "Functions", lead: `Every function of igdb-kit ${minor}, by topic.` },
  ];
  const kept = new Set(own.map((p) => p.path));
  const pages = await Promise.all(
    own.map(async ({ path: page, title, lead }) => {
      const file = await readFile(path.join(folder, mdPath(page)), "utf8");
      // A page that is not kept is the latest docs' alone: a link to it leads there.
      const text = file.replace(/\]\((\/[^)#\s]*)/g, (link, to) =>
        kept.has(to.replace(/\.md$/, "")) ? `](${at({ path: to }).path}` : link,
      );
      return at({ path: page, title, lead, text });
    }),
  );
  const byPath = new Map(pages.map((p) => [p.path, p]));
  return {
    version: index.version,
    minor,
    base,
    guides: index.guides.map((g) => ({
      label: g.label,
      guides: g.pages.map(at).map((p) => ({
        ...p,
        slug: p.path === base ? "getting-started" : (p.path.split("/").pop() ?? ""),
        heads: headsOf(byPath.get(p.path)?.text ?? ""),
      })),
    })),
    functions: index.functions.map((g) => ({ label: g.label, topics: g.pages.map(at) })),
    operators: index.operators.map((o) => ({ ...o, href: base + o.href })),
    names: new Map(Object.entries(index.names).map(([name, to]) => [name, base + to])),
    pages: byPath,
  };
}

/** Orders versions: 0.13, then 0.9. */
export const newestFirst = (a: string, b: string) => b.localeCompare(a, "en", { numeric: true });

let all: Promise<Older[]> | undefined;
/** Every version kept, the last one first. */
export function olders() {
  all ??= readdir(OLDER).then((found) =>
    Promise.all(found.sort(newestFirst).map((minor) => readOlder(path.join(OLDER, minor)))),
  );
  return all;
}

/** The version that an address starts with: v0.13. */
export const olderOf = async (version: string) => (await olders()).find((v) => v.base === `/${version}`);

/** The addresses of the older pages, as the routes of a section take them. */
export const olderParams = async (section: "guides" | "functions") =>
  (await olders()).flatMap((v) =>
    [...v.pages.keys()]
      .map((p) =>
        p
          .slice(v.base.length + 1)
          .split("/")
          .filter(Boolean),
      )
      .filter(([first]) => (first === "functions") === (section === "functions"))
      .map((page) => ({ version: v.base.slice(1), page: section === "functions" ? page.slice(1) : page })),
  );

/** What the header offers: the latest docs, then those before them. */
export async function versions(): Promise<Version[]> {
  const before = await olders();
  const latest = [
    "/guides",
    "/functions",
    ...(await guides()).map((g) => g.path),
    ...allTopics.map((t) => `/functions/${t.slug}`),
  ];
  const has = [latest, ...before.map((v) => [...v.pages.keys()].map((p) => p.slice(v.base.length) || "/"))];
  const every = [...new Set(has.flat())];
  const now = minorOf(KIT.version);
  return [{ version: KIT.version, minor: now, base: "" }, ...before].map(({ version, minor, base }, i) => ({
    number: version,
    minor,
    base,
    lacks: every.filter((page) => !has[i]?.includes(page)),
    ...(base !== "" && minor === now && { early: true }),
  }));
}
