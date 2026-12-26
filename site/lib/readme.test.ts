// npm serves the README and the messages of the last version: a link that
// leads nowhere stays there until the next one.
import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { marked, type Tokens } from "marked";
import sitemap from "../app/sitemap";
import { guides } from "./guides";
import { SITE } from "./site";

const kit = `${import.meta.dir}/../../packages/igdb-kit`;
const tokens = marked.lexer(readFileSync(`${kit}/README.md`, "utf8"));
const links: string[] = [];
marked.walkTokens(tokens, (t) => {
  if (t.type === "link") links.push(t.href);
  if (t.type === "html") links.push(t.raw);
});
for (const file of readdirSync(`${kit}/src`, { recursive: true, encoding: "utf8" })) {
  if (!file.endsWith(".ts")) continue;
  links.push(
    ...(readFileSync(`${kit}/src/${file}`, "utf8").match(/https:\/\/igdb-kit\.7ibo\.dev[^\s"'`)\\]*/g) ?? []),
  );
}
const all = (await guides()).map((g) => ({ ...g, url: g.path === "/" ? SITE : `${SITE}${g.path}` }));

test("a link of the README or of a message to the docs leads to a page, and to a heading it has", async () => {
  // npm and GitHub do not complete an address the same way: each one is whole.
  expect(links.filter((href) => !/^(https:\/\/|mailto:)/.test(href))).toEqual([]);
  const pages = (await sitemap()).map((p) => p.url);
  const served = (url: string) => existsSync(`${import.meta.dir}/../app${url.slice(SITE.length)}/route.ts`);
  const dead = links.filter((href) => {
    if (!href.startsWith(SITE)) return false;
    const [page = "", id] = href.split("#");
    if (id) return !all.find((g) => g.url === page)?.heads.some((h) => h.id === id);
    return !pages.includes(page) && !served(page);
  });
  expect(dead).toEqual([]);
});

test("its table names every guide, and none is linked on GitHub", () => {
  const tables = tokens.filter((t): t is Tokens.Table => t.type === "table");
  const rows = tables.flatMap((t) => t.rows.map((r) => r[0]?.text));
  expect(all.filter((g) => !rows.includes(`[${g.title}](${g.url})`)).map((g) => g.slug)).toEqual([]);
  // On main, a guide can be ahead of the version npm serves.
  expect(links.filter((href) => /\/packages\/igdb-kit\/docs\b/.test(href))).toEqual([]);
});
