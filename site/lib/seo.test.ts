import { expect, test } from "bun:test";
import { guideOrder, guides } from "./md";
import { allEndpoints, leads } from "./schema";
import { CHANGELOG, endpointDescription, endpointTitle, GUIDE, GUIDES, HOME, INDEX } from "./seo";
import { NAME } from "./site";

const pages = [
  { path: "/", ...HOME },
  ...[INDEX, GUIDES, CHANGELOG, ...Object.values(GUIDE)].map((p) => ({ ...p, path: p.title })),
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

test("every guide is described, and none that is gone", async () => {
  const slugs = (await guides()).map((g) => g.slug).sort();
  expect(Object.keys(GUIDE).sort()).toEqual(slugs);
  expect([...guideOrder].sort()).toEqual(slugs);
});

test("every table says what it holds in a sentence of its own", () => {
  // leadOf() still builds one for a table IGDB adds, until it is written.
  expect(allEndpoints.filter((e) => !leads[e])).toEqual([]);
  expect(Object.keys(leads).filter((e) => !allEndpoints.includes(e))).toEqual([]);
});
