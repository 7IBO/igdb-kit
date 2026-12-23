import { expect, test } from "bun:test";
import { changelog, changelogText } from "./changelog";
import { BROUGHT } from "./releases";

test("the changelog's menu says what each version brought, and its text which ones break code", async () => {
  const { toc, html } = await changelog();
  // The latest may wait for its words: its version comes from the release's own pull request.
  for (const line of toc.slice(1)) expect([line.lead, line.title]).not.toEqual([line.lead, ""]);
  expect(Object.keys(BROUGHT).filter((v) => !toc.some((line) => line.lead === v))).toEqual([]);
  const said = /<p>(.*?)<\/p>/.exec(html)?.[1];
  for (const minor of ["0.5", "0.6", "0.7", "0.8"]) expect(said).toContain(`href="#v${minor}.0"`);
  // The same without a tag for who reads it as Markdown.
  const text = await changelogText();
  expect(text).toMatch(/^## 0\.8\.0 \((.+, )?breaking changes\)$/m);
  expect(text.replace(/`[^`]*`/g, "")).not.toMatch(/<\w/);
});

test("each change is a line that opens on its details, marked when it breaks code", async () => {
  const { html } = await changelog();
  const page = html.replace(/<pre[\s\S]*?<\/pre>/g, "");
  const { changes, opened } = {
    changes: (await changelogText()).match(/^- /gm)?.length ?? 0,
    opened: page.match(/<details class="fold">/g)?.length ?? 0,
  };
  const lists = [...page.matchAll(/<ul class="log">/g)].length;
  expect(lists).toBeGreaterThan(16);
  // A line with nothing more to say does not open.
  expect(changes - opened).toBeGreaterThanOrEqual(0);
  expect(changes - opened).toBeLessThan(6);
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
