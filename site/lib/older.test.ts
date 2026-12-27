// The docs of the versions before this one, read as the site draws them. What today's would be, once
// kept, is held to the same: the script runs once a version, and has to work that day.
import { expect, test } from "bun:test";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { olderText } from "./md";
import { type Older, olderParams, olders, readOlder, versions } from "./older";
import { find } from "./search";
import { olderEntries } from "./search-index";
import { inVersion, type Version, versionOf } from "./versions";

async function today() {
  const out = await mkdtemp(path.join(tmpdir(), "docs-"));
  const run = Bun.spawnSync(["bun", "scripts/keep-docs.ts", out]);
  const [, folder = ""] = /^(.+): the docs of/.exec(run.stdout.toString()) ?? [];
  if (!folder) throw new Error(run.stderr.toString());
  return readOlder(folder);
}
const kept = await olders();
const every = [...kept, await today()];

/** Its pages as HTML, and the parts of each that an address can lead to. */
async function drawn(v: Older) {
  const pages = [...v.pages.values()].map(async (p) => [p.path, await olderText(v, p)] as const);
  const html = new Map(await Promise.all(pages));
  const parts = new Map(
    [...html].map(([at, text]) => [
      at,
      new Set([...text.matchAll(/ id="([^"]+)"/g)].map(([, id = ""]) => id)),
    ]),
  );
  const leads = (href: string) => {
    const [page = "", part] = href.split("#");
    return Boolean(part ? parts.get(page)?.has(part) : parts.has(page));
  };
  return { html, leads };
}

test("a function, an operator and a section of an earlier version are where its menu and its search say", async () => {
  for (const v of every) {
    const { html, leads } = await drawn(v);
    const own = (await olderEntries(v)).map((i) => i.href).filter((href) => href.startsWith(v.base));
    expect(own.length).toBeGreaterThan(400);
    expect([...own, ...v.names.values()].filter((href) => !leads(href))).toEqual([]);
    // Its own pages lead to one another, and to the latest docs for the pages it has not.
    const links = [...html.values()].flatMap((text) => [...text.matchAll(/ href="(\/[^"]*)"/g)]);
    const to = links.map(([, href = ""]) => href);
    expect(to.filter((href) => href.startsWith(v.base) && !leads(href))).toEqual([]);
    expect(to.filter((href) => leads(v.base + href.replace(/^\/(?=#|$)/, "")))).toEqual([]);
  }
});

test("a page of functions kept as Markdown gets its calls and its lists back", async () => {
  for (const v of every) {
    const { html } = await drawn(v);
    const pages = [...html].filter(([at]) => at.includes("/functions/"));
    const text = pages.map(([, page]) => page).join("");
    expect(text).not.toMatch(/<th[^>]*>(Option|Key|Property|Function|Operator)</);
    expect(text.match(/<h2 /g)?.length).toBe(
      v.functions.flatMap((g) => g.topics.flatMap((t) => t.entries)).length,
    );
    expect(text.match(/class="call/g)?.length).toBeGreaterThan(80);
    expect(text.match(/class="opts/g)?.length).toBeGreaterThan(40);
  }
});

test("the search of an earlier version finds its own functions, and IGDB's tables", async () => {
  for (const v of kept) {
    const pool = await olderEntries(v);
    const first = (text: string) => find(pool, text).list[0]?.href;
    expect(first("releaseDate")).toBe(`${v.base}/functions/releases#releaseDate`);
    expect(first("release calendar")).toBe(`${v.base}/guides/releases`);
    expect(first("ps5")).toBe("/reference/platforms#PlayStation5");
    const keys = pool.map((i) => `${i.kind}: ${i.title} ${i.href}`);
    expect(keys.filter((key, n) => keys.indexOf(key) !== n)).toEqual([]);
  }
});

test("every page kept has its address", async () => {
  const [guides, functions] = await Promise.all([olderParams("guides"), olderParams("functions")]);
  const at = (section: string) => (p: { version: string; page: string[] }) =>
    `/${[p.version, section, ...p.page].filter(Boolean).join("/")}`;
  expect([...guides.map(at("")), ...functions.map(at("functions"))].sort()).toEqual(
    kept.flatMap((v) => [...v.pages.keys()]).sort(),
  );
});

test("another version opens the page being read, or its first one when it has not got it", async () => {
  const two = (await versions()).slice(0, 2) as [Version, Version];
  const [latest, before] = two;
  const at = before.base;
  for (const [page, there] of [
    ["/", at],
    ["/guides", `${at}/guides`],
    ["/guides/queries", `${at}/guides/queries`],
    ["/functions/releases", `${at}/functions/releases`],
  ] as const) {
    expect(inVersion(before, page, two)).toBe(there);
    expect(inVersion(latest, there, two)).toBe(page);
    expect([versionOf(page, two), versionOf(there, two)]).toEqual([latest, before]);
  }
  for (const page of ["/reference/games", "/changelog", "/guides/compared"])
    expect(inVersion(before, page, two)).toBe(at);
  expect(inVersion(latest, "/guides/compared", two)).toBe("/guides/compared");
  // An address that only starts like it is no page of that version.
  expect(versionOf(`${at}0/guides`, two)).toBe(latest);
});
