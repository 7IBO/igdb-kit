// npm shows the README of the last version: a link that leads nowhere stays
// there until the next one.
import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import sitemap from "../app/sitemap";
import { guides } from "./guides";
import { SITE } from "./site";

const readme = readFileSync(`${import.meta.dir}/../../packages/igdb-kit/README.md`, "utf8");
const links = [...readme.matchAll(/\]\((https:\/\/[^)]+)\)/g)].map(([, href = ""]) => href);
const docs = links.filter((href) => href.startsWith(SITE));

const all = (await guides()).map((g) => ({ ...g, url: g.path === "/" ? SITE : `${SITE}${g.path}` }));

test("a link of the README to the docs leads to a page, and to a heading it has", async () => {
  const pages = (await sitemap()).map((p) => p.url);
  const served = (url: string) => existsSync(`${import.meta.dir}/../app${url.slice(SITE.length)}/route.ts`);
  const dead = docs.filter((href) => {
    const [page = "", id] = href.split("#");
    if (id) return !all.find((g) => g.url === page)?.heads.some((h) => h.id === id);
    return !pages.includes(page) && !served(page);
  });
  expect(dead).toEqual([]);
});

test("the README leads to every guide on the docs, and to none on GitHub", () => {
  expect(all.filter((g) => !docs.includes(g.url)).map((g) => g.slug)).toEqual([]);
  // On main, a guide can be ahead of the version npm serves.
  expect(links.filter((href) => href.includes("/packages/igdb-kit/docs/"))).toEqual([]);
});
