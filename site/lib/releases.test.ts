// These tests run before each release too: nothing here may depend on what the
// next one holds, or a version of the package would wait for its docs.
import { expect, test } from "bun:test";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { changelog, changelogText } from "./changelog";
import { minorOf, olders } from "./older";
import { BROUGHT } from "./releases";
import { KIT } from "./schema";

/** The minor version that the pending changesets lead to, if one asks for it. */
async function nextMinor() {
  const root = path.join(process.cwd(), "..");
  const files = (await readdir(path.join(root, ".changeset"))).filter((f) => f.endsWith(".md"));
  const pending = await Promise.all(files.map((f) => readFile(path.join(root, ".changeset", f), "utf8")));
  if (!pending.some((text) => /^"igdb-kit": minor$/m.test(text))) return;
  const { version } = await Bun.file(path.join(root, "packages", "igdb-kit", "package.json")).json();
  const [major, minor] = version.split(".");
  return `${major}.${Number(minor) + 1}`;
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
  // The kind of a change is said only in a version that has two.
  expect(breaking).not.toContain('class="kind"');
  expect(/<h2 id="v0\.8\.0">[\s\S]*?(?=<h2)/.exec(page)?.[0].match(/class="kind"/g)?.length).toBe(2);
});
