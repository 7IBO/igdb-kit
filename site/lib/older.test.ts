// The docs of the versions before this one, read as the site draws them. What today's would be, once
// kept, is held to the same: the script runs once a version, and has to work that day.
import { afterAll, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { markdownPages } from "./markdown";
import { functionGroups, guideGroups, olderText } from "./md";
import { type Older, olderParams, olders, readOlder, versions } from "./older";
import { find } from "./search";
import { olderEntries } from "./search-index";
import { isFile } from "./site";
import { inVersion, isShared, sameIn, type Version, versionOf } from "./versions";

const out = await mkdtemp(path.join(tmpdir(), "docs-"));
afterAll(() => rm(out, { recursive: true }));
async function today() {
  const run = Bun.spawnSync(["bun", "scripts/keep-docs.ts", out, "--unreleased"]);
  const [, folder = ""] = /^(.+): the docs of/.exec(run.stdout.toString()) ?? [];
  if (!folder) throw new Error(run.stderr.toString());
  return readOlder(folder);
}
const kept = await olders();
const every = [...kept, await today()];

/** What a reader sees of a piece of HTML. */
const plainOf = (html = "") =>
  html
    .replace(/<[^>]+>/g, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&");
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
    // Its own pages lead to one another, and to the latest docs for the pages it has not. So do its two lists.
    const topics = v.functions.flatMap((g) => g.topics);
    const lists = [await guideGroups(v.guides, v.names), await functionGroups(topics, v.names)];
    const lines = lists.flat().flatMap((g) => g.lines.map((l) => l.html));
    const links = [...html.values(), ...lines].flatMap((text) => [...text.matchAll(/ href="(\/[^"]*)"/g)]);
    const to = links.map(([, href = ""]) => href.replace(/\.md(?=#|$)/, ""));
    expect(to.filter((href) => href.startsWith(v.base) && !leads(href))).toEqual([]);
    expect(to.filter((href) => leads(v.base + href.replace(/^\/(?=#|$)/, "")))).toEqual([]);
    // IGDB's tables are the latest docs' alone. In the guides on the raw API, a word such as `genres` names one.
    expect(html.get(`${v.base}/guides/raw-api`)).toContain(' href="/reference/genres"');
    // Named as a file, a page's Markdown stays one.
    expect(html.get(`${v.base}/guides/mcp`)).toContain(` href="${v.base}/guides/releases.md"`);
  }
});

test("a page of functions kept as Markdown gets its calls, its lists and what its examples say back", async () => {
  for (const v of every) {
    const { html } = await drawn(v);
    const of = <T>(all: Iterable<[string, T]>) =>
      [...all].filter(([at]) => at.includes("/functions/")).map(([, x]) => x);
    const text = of(html).join("");
    const md = of([...v.pages].map(([at, p]) => [at, p.text])).join("");
    const count = (all: string, what: RegExp) => all.match(what)?.length ?? 0;
    expect(count(text, /<h2 /g)).toBe(v.functions.flatMap((g) => g.topics.flatMap((t) => t.entries)).length);
    // A call is the first code of a part, in one line; under its name, or under the module it comes from.
    const calls = count(md, /^## .+\n\n(?:From .+\n\n)?```ts\n.+\n```$/gm);
    expect(calls).toBeGreaterThan(100);
    expect(count(text, /class="call"/g)).toBe(calls);
    // The head of a list names no more than its first column.
    const lists = count(md, /^\| \w+ \|(?: Type \|)?(?: Default \|)? \|$/gm);
    expect(lists).toBeGreaterThan(80);
    expect(count(text, /<dl class="opts"/g)).toBe(lists);
    // Two under one function are each called by what they are passed as.
    const named = count(md, /^\| [a-z]\w* \|(?: Type \|)?(?: Default \|)? \|$/gm);
    expect(named).toBeGreaterThan(1);
    expect(count(text, /<p class="opts-of">/g)).toBe(named);
    const typed = [...md.matchAll(/^\| \w+ \| Type \|(?: Default \|)? \|\n.+\n((?:\|.+\n?)+)/gm)].map(
      ([, rows = ""]) => rows,
    );
    expect(count(text, /class="ty"/g)).toBe(count(typed.join(""), /^\| `[^`]+` \| `/gm));
    // IGDB's field first, then the call.
    const said = [...md.matchAll(/^\| .+ \| Gives \| \|\n.+\n\| `([^`]+)`.*\n\| `([^`]+)`/gm)];
    expect(said.length).toBeGreaterThan(8);
    const both = text.matchAll(/<div class="both">.*?<dt><code>(.*?)<\/code>.*?<dt><code>(.*?)<\/code>/gs);
    expect([...both].map(([, field, call]) => [plainOf(field), plainOf(call)])).toEqual(
      said.map(([, field, call]) => [field, call]),
    );
    expect(text).not.toMatch(/<th\b[^>]*><\/th>/);
  }
});

test("a command that installs or runs an earlier version names it", async () => {
  for (const v of every) {
    const lists = await Promise.all([
      guideGroups(v.guides),
      functionGroups(v.functions.flatMap((g) => g.topics)),
    ]);
    const lines = lists.flat().flatMap((g) => g.lines.map((l) => plainOf(l.html)));
    const text = [...[...v.pages.values()].map((p) => p.text), ...lines].join("\n");
    expect(text).toContain(`npm install igdb-kit@${v.minor}`);
    expect(text).toContain(`"igdb-kit@${v.minor}", "mcp"`);
    expect(text).not.toMatch(/(?:install|add|dlx|npx|bunx|-y|"-y",) "?igdb-kit(?!@)/);
  }
});

test("docs that tell of what is not out are not kept", async () => {
  const pending = (await readdir("../.changeset")).some((f) => f.endsWith(".md") && f !== "README.md");
  const again = path.join(out, "again");
  const run = Bun.spawnSync(["bun", "scripts/keep-docs.ts", again]);
  expect({ stops: run.exitCode === 1, kept: existsSync(again) }).toEqual({ stops: pending, kept: !pending });
});

test("the search of an earlier version finds its own functions, and IGDB's tables", async () => {
  for (const v of kept) {
    const pool = await olderEntries(v);
    const first = (text: string) => find(pool, text).list[0]?.href;
    expect(first("releaseDate")).toBe(`${v.base}/functions/releases#releaseDate`);
    expect(first("release calendar")).toBe(`${v.base}/guides/releases`);
    expect(first("notIn")).toBe(`${v.base}/functions/conditions#numbers`);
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
    for (const part of ["", "#a-part"]) {
      expect(inVersion(before, page + part, two)).toBe(there + part);
      expect(inVersion(latest, there + part, two)).toBe(page + part);
    }
    expect([versionOf(page, two), versionOf(there, two)]).toEqual([latest, before]);
  }
  for (const page of ["/reference/games", "/changelog", "/guides/compared", "/guides/compared#a-part"])
    expect(inVersion(before, page, two)).toBe(at);
  expect(inVersion(latest, "/guides/compared", two)).toBe("/guides/compared");
  expect(sameIn(before, "/guides/compared", two)).toBeUndefined();
  // An address that only starts like it is no page of that version.
  expect(versionOf(`${at}0/guides`, two)).toBe(latest);
});

test("the reference, the changelog and the legal pages are of no version: their reader stays on their own", async () => {
  const all = await versions();
  const paths = [...(await markdownPages()).map((p) => p.path), "/not-a-page"];
  const reference = paths.filter((page) => page.startsWith("/reference"));
  expect(paths.filter((page) => isShared(page, all))).toEqual([
    ...reference,
    "/changelog",
    "/legal",
    "/privacy",
    "/not-a-page",
  ]);
  // An address says its version, even when no page is there.
  for (const v of kept) expect(isShared(`${v.base}/not-a-page`, all)).toBe(false);
});

test("a link to a file is told from one to a page of a version, and from an address to write to", () => {
  expect(
    ["/igdb.md", "/v0.13/guides/queries.md#dates", "/openapi.json?v=1"].filter((x) => !isFile(x)),
  ).toEqual([]);
  expect(["/v0.13", "/v0.13/guides", "/guides#v0.13.0", "mailto:hello@7ibo.dev"].filter(isFile)).toEqual([]);
});
