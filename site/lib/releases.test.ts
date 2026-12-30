// These tests run before each release too: nothing here may depend on what the
// next one holds, or a version of the package would wait for its docs.
import { expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { GROUPS } from "../../scripts/release-notes";
import { BREAKS, changelog, changelogText } from "./changelog";
import { llmsText } from "./markdown";
import { minorOf, newestFirst, olders, versions } from "./older";
import { BROUGHT } from "./releases";
import { leadsOn, RETIRED } from "./retired";
import { KIT } from "./schema";

/** How Next.js reads the addresses of its settings. It gives no types for it. */
const { match, compile } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp") as {
  match: (source: string) => (address: string) => false | { params: object };
  compile: (destination: string) => (params: object) => string;
};

/** The version that the pending changesets lead to, when they ask for more than a fix: 0.14. */
async function nextMinor() {
  const root = path.join(process.cwd(), "..");
  const files = (await readdir(path.join(root, ".changeset"))).filter((f) => f.endsWith(".md"));
  const pending = await Promise.all(files.map((f) => readFile(path.join(root, ".changeset", f), "utf8")));
  const asks = (kind: string) => pending.some((text) => text.includes(`\n"igdb-kit": ${kind}\n`));
  const { version } = await Bun.file(path.join(root, "packages", "igdb-kit", "package.json")).json();
  const [major, minor] = version.split(".").map(Number);
  if (asks("major")) return `${major + 1}.0`;
  if (asks("minor")) return `${major}.${minor + 1}`;
}

test("the changelog's menu says what each version brought, and its text which ones break code", async () => {
  const { toc, html } = await changelog();
  const next = await nextMinor();
  const known = new Set([next, ...toc.map((line) => line.lead)]);
  if (next) expect(Object.keys(BROUGHT)).toContain(next);
  expect(Object.keys(BROUGHT).filter((v) => !known.has(v))).toEqual([]);
  const said = /<p>(.*?)<\/p>/.exec(html)?.[1];
  for (const minor of ["0.5", "0.6", "0.7", "0.8"]) expect(said).toContain(`href="#v${minor}.0"`);
  // The same without a tag for who reads it as Markdown.
  const text = await changelogText();
  expect(text).toMatch(/^## 0\.8\.0 \((.+, )?breaking changes\)$/m);
  expect(text.replace(/`[^`]*`/g, "")).not.toMatch(/<\w/);
});

test("the docs of a version are kept as soon as a change calls for the next one", async () => {
  const kept = (await olders()).map((v) => v.minor);
  // Later they would tell of a version that nobody has: CONTRIBUTING.md, Keeping a version's docs.
  if (await nextMinor()) expect(kept[0]).toBe(minorOf(KIT.version));
  expect(new Set(kept).size).toBe(kept.length);
  // The header offers the last ones alone.
  expect(kept.length).toBeLessThan(4);
  expect(["0.9", "0.14", "0.13"].sort(newestFirst)).toEqual(["0.14", "0.13", "0.9"]);
});

test("the header, llms.txt and the changelog offer them once the version after them is out", async () => {
  const [latest, ...before] = await versions();
  expect([latest?.number, latest?.minor, latest?.base]).toEqual([KIT.version, minorOf(KIT.version), ""]);
  const told = [await llmsText(), await changelogText()];
  for (const v of before) {
    // Until then the latest docs are theirs.
    expect(v.early ?? false).toBe(v.minor === latest?.minor);
    expect(told.map((text) => text.includes(v.base))).toEqual([!v.early, !v.early]);
  }
});

test("the addresses of a version whose docs have gone lead to the latest's", async () => {
  // 0.13 is the first one whose docs had an address of their own.
  const had = (await changelog()).toc.map((line) => line.lead).filter((v) => newestFirst(v, "0.13") <= 0);
  const before = had.filter((v) => v !== minorOf(KIT.version));
  const kept = (await olders()).map((v) => v.minor);
  expect(before.filter((v) => kept.includes(v) === RETIRED.includes(v))).toEqual([]);
  expect(RETIRED.filter((v) => !before.includes(v))).toEqual([]);
  const leads = (address: string) => {
    for (const { source, destination } of leadsOn("0.9")) {
      const found = match(source)(address);
      if (found) return compile(destination)(found.params);
    }
  };
  expect(leads("/v0.9")).toBe("/");
  expect(leads("/v0.9.md")).toBe("/index.md");
  expect(leads("/v0.9/guides")).toBe("/guides");
  expect(leads("/v0.9/functions/releases.md")).toBe("/functions/releases.md");
  for (const other of ["/", "/guides", "/v0.90", "/v0.90/guides", "/v019/guides"])
    expect(leads(other)).toBeUndefined();
});

test("each change is a line that opens on its details, marked when it breaks code", async () => {
  const { html } = await changelog();
  const page = html.replace(/<pre[\s\S]*?<\/pre>/g, "");
  const changes = (await changelogText()).split(/^- /m).slice(1);
  const longer = changes.filter((c) => c.split(/^#/m)[0]?.trim().includes("\n"));
  const lists = [...page.matchAll(/<ul class="log">/g)].length;
  expect(lists).toBeGreaterThan(16);
  expect(changes.length).toBeGreaterThan(90);
  // A line with nothing more to say does not open.
  expect(page.match(/<details class="fold">/g)?.length).toBe(longer.length);
  // What one clicks holds no link, and nothing of Markdown is left in the text.
  for (const [, said = ""] of page.matchAll(/<summary><span>(.*?)<\/span><\/summary>/g)) {
    expect(said).not.toMatch(/<a |`|\*\*|\]\(/);
  }
  expect(page).not.toMatch(/>\s*- |```/);
  const breaking = /<h2 id="v0\.7\.0">[\s\S]*?(?=<h2)/.exec(page)?.[0] ?? "";
  expect(breaking).toMatch(/<b class="breaks">Breaking<\/b><\/span><\/summary>/);
  // A changeset says how the change shows.
  for (const title of Object.keys(GROUPS)) expect(`A change.\n\n${title}:\n\n- One.`).toMatch(BREAKS);
  // The kind of a change is said only in a version that has two.
  expect(breaking).not.toContain('class="kind"');
  expect(/<h2 id="v0\.8\.0">[\s\S]*?(?=<h2)/.exec(page)?.[0].match(/class="kind"/g)?.length).toBe(2);
});
