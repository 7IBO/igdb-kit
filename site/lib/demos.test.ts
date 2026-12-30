import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { HANDS } from "./by-hand.gen";
import { DEMOS, demoFor } from "./demos";
import { ENUMS_INTRO } from "./enums";
import { EXAMPLES, GUIDES } from "./examples.gen";
import { functionTopic } from "./md";
import { TOPICS } from "./topics";

const DOCS = path.join(import.meta.dir, "../../packages/igdb-kit/docs");
const blocks = [
  ...readdirSync(DOCS)
    .filter((f) => f.endsWith(".md"))
    .map((f) => readFileSync(path.join(DOCS, f), "utf8")),
  ENUMS_INTRO,
].flatMap((md) => [...md.matchAll(/```tsx?\n([\s\S]*?)```/g)].map(([, code = ""]) => code));

test("a demo belongs to one block of the guides", () => {
  const held = blocks.map((code) => demoFor(code)).filter((d) => d !== undefined);
  expect(held.toSorted()).toEqual(Object.keys(DEMOS).toSorted());
});

/** What makes a query of the guides one that Try it cannot run, by what its code holds. */
const NOT_RUN: [why: string, held: RegExp][] = [
  ["a file of the reader's app", /^\/\/ \S+\.tsx?\n/],
  ["it is measured, and its figures are under it", /^\/\/ With /],
  ["it writes to the reader's database", /\bdb\./],
  ["it reads a list to its end", /\biterate\(\)/],
  ["it builds the client", /createIGDB\(/],
  ["it takes an id, or a type, of the reader's", /findById\(id\)|raw<Game\[\]>/],
  ["it shows an error", /catch ?\(\(?error\)/],
  ["it shows a filter, and asks for nothing", /^igdb\.games\.where\([^\n]*;\nigdb\.games\.where\([^\n]*;\n$/],
  ["it shows what an address holds", /parseStoreUrl\(/],
];
test("Try it runs each query of the guides that can be run", () => {
  const queries = blocks.filter((code) => /(?<![.\w])igdb\s*\.(?!webhooks)/.test(code) && !demoFor(code));
  expect(queries.filter((code) => !NOT_RUN.some(([, is]) => is.test(code)))).toEqual([]);
  // A reason that holds for no block any more goes away with it.
  expect(NOT_RUN.filter(([, is]) => !queries.some((code) => is.test(code))).map(([why]) => why)).toEqual([]);
});

// They run on the docs' own key: a subscription would be one of its Twitch application.
test("no example the docs server runs touches webhooks", () => {
  const code = [
    ...Object.values(EXAMPLES).map((x) => x.code),
    ...[...Object.values(GUIDES), ...Object.values(HANDS)].map(String),
  ];
  expect(code.filter((text) => /webhook/i.test(text))).toEqual([]);
  expect(Object.keys(GUIDES)).toEqual(Object.keys(DEMOS));
});

test("the example of a function runs from its page, and is its own", async () => {
  const pages = await Promise.all(TOPICS.flatMap((g) => g.topics).map((t) => functionTopic(t.slug)));
  const shown = pages.flatMap((html) => [...html.matchAll(/data-run="([^"]+)"/g)].map(([, id = ""]) => id));
  expect(shown.filter((id) => !id.startsWith("fn-"))).toEqual([]);
  expect(shown.toSorted()).toEqual(
    Object.keys(EXAMPLES)
      .map((key) => `fn-${key}`)
      .toSorted(),
  );
});
