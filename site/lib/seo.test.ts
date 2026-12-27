import { expect, test } from "bun:test";
import { Glob } from "bun";
import { functionPages } from "./functions";
import { guideOrder, guides } from "./guides";
import { titleLines } from "./og";
import { allEndpoints, title as endpointName, leads } from "./schema";
import {
  CHANGELOG,
  ENUMS,
  endpointDescription,
  endpointTitle,
  FUNCTIONS,
  GUIDE,
  GUIDES,
  HOME,
  INDEX,
  LEGAL,
  PRIVACY,
  TOPIC,
} from "./seo";
import { NAME } from "./site";
import { TOPICS } from "./topics";

const pages = [
  { path: "/", ...HOME },
  ...[INDEX, ENUMS, FUNCTIONS, GUIDES, CHANGELOG, LEGAL, PRIVACY].map((p) => ({ ...p, path: p.title })),
  ...[...Object.values(GUIDE), ...Object.values(TOPIC)].map((p) => ({ ...p, path: p.title })),
  ...allEndpoints.map((e) => ({ path: e, title: endpointTitle(e), description: endpointDescription(e) })),
];

test("every page has a title and a description of its own, of a length search results show", () => {
  const wrong = pages.filter((p) => {
    const title = p.path === "/" ? p.title : `${p.title} · ${NAME}`;
    return title.length > 60 || p.description.length > 160 || p.description.length < 70;
  });
  expect(wrong.map((p) => `${p.path} ${p.title.length} ${p.description.length}`)).toEqual([]);
  expect(new Set(pages.map((p) => p.title)).size).toBe(pages.length);
  expect(new Set(pages.map((p) => p.description)).size).toBe(pages.length);
});

test("a share image's title is cut at a space, on two lines that hold in the image", () => {
  // A page of functions and one of the reference have a title of their own on their image.
  const titles = [
    ...[HOME, INDEX, ENUMS, FUNCTIONS, GUIDES, ...Object.values(GUIDE)].map((p) => p.title),
    ...TOPICS.flatMap((g) => g.topics.map((t) => t.title)),
    ...allEndpoints.map((e) => `IGDB ${endpointName(e).toLowerCase()}`),
  ];
  const wrong = titles.map(titleLines).filter((lines) => lines.some((line) => line.length > 32));
  expect(wrong).toEqual([]);
  expect(titleLines("igdb-kit, fetch and igdb-api-node compared")).toEqual([
    "igdb-kit, fetch and",
    "igdb-api-node compared",
  ]);
});

test("every page has its share image beside it", () => {
  // A page states its own openGraph, which drops the image of a folder above, a route group's
  // parent included.
  const app = `${import.meta.dir}/../app`;
  const beside = (name: string) =>
    [...new Glob(`**/${name}.tsx`).scanSync(app)].map((f) => f.replace(`${name}.tsx`, "")).sort();
  // Those of an earlier version state none: they share the image of their folder.
  const own = beside("page").filter((at) => !at.startsWith("[version]/"));
  expect(beside("opengraph-image")).toEqual([...own, "[version]/"].sort());
});

test("every guide is described, and none that is gone", async () => {
  const all = await guides();
  // The home page has its own title, above.
  const under = all.filter((g) => g.path !== "/").map((g) => g.slug);
  expect(Object.keys(GUIDE).sort()).toEqual(under.sort());
  expect([...guideOrder].sort()).toEqual(all.map((g) => g.slug).sort());
  // Each one says where to go after it, and why.
  for (const g of all) expect(`${g.slug}: ${g.heads.at(-1)?.title}`).toMatch(/: (Next|Where to go next)$/);
  expect(all.filter((g) => !g.lead).map((g) => g.slug)).toEqual([]);
});

test("every page of functions is described, and none that is gone", () => {
  expect(Object.keys(TOPIC).sort()).toEqual(TOPICS.flatMap((g) => g.topics.map((t) => t.slug)).sort());
});

test("the title of a page of functions opens on its heading, then names functions of that page", async () => {
  const pages = await functionPages();
  for (const { slug, title } of TOPICS.flatMap((g) => g.topics)) {
    const [heading, names = ""] = (TOPIC[slug]?.title ?? "").split(/: (.*)/);
    expect(heading).toBe(title);
    const named = names.match(/\w+(?=\(\))|\w+Error/g) ?? [];
    expect(named.map((n) => pages.get(n)?.split("#")[0] ?? n)).toEqual(named.map(() => `/functions/${slug}`));
    expect(named).not.toEqual([]);
  }
});

test("every table says what it holds in a sentence of its own", () => {
  // leadOf() still builds one for a table IGDB adds, until it is written.
  expect(allEndpoints.filter((e) => !leads[e])).toEqual([]);
  expect(Object.keys(leads).filter((e) => !allEndpoints.includes(e))).toEqual([]);
});
