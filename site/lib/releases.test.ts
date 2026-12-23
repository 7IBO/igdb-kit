import { expect, test } from "bun:test";
import { changelog } from "./md";
import { BROUGHT } from "./releases";

test("the changelog's menu says what each version brought, and its text which ones break code", async () => {
  const { toc, markdown } = await changelog();
  // The latest may wait for its words: its version comes from the release's own pull request.
  for (const line of toc.slice(1)) expect([line.lead, line.title]).not.toEqual([line.lead, ""]);
  expect(Object.keys(BROUGHT).filter((v) => !toc.some((line) => line.lead === v))).toEqual([]);
  const said = markdown.split("\n\n")[1];
  for (const minor of ["0.5", "0.6", "0.7", "0.8"]) expect(said).toContain(`[${minor}](#v${minor}.0)`);
});
