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
