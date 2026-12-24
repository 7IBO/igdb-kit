import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DEMOS, demoFor } from "./demos";
import { EXAMPLES } from "./examples.gen";
import { functionTopic } from "./md";
import { TOPICS } from "./topics";

const blocks = (md: string) => [...md.matchAll(/```ts\n([\s\S]*?)```/g)].map(([, code = ""]) => code);
const DOCS = path.join(import.meta.dir, "../../packages/igdb-kit/docs");

test("a demo belongs to one block of the guides", () => {
  const guides = readdirSync(DOCS)
    .filter((f) => f.endsWith(".md"))
    .flatMap((f) => blocks(readFileSync(path.join(DOCS, f), "utf8")));
  const held = guides.map((code) => demoFor(code)).filter((d) => d !== undefined);
  expect(held.toSorted()).toEqual(Object.keys(DEMOS).toSorted());
});

// They run on the docs' own key: a subscription would be one of its Twitch application.
test("no example the docs server runs touches webhooks", () => {
  const code = [
    ...Object.values(EXAMPLES).map((x) => x.code),
    ...Object.values(DEMOS).map((x) => `${x.find}${x.run}`),
  ];
  expect(code.filter((text) => /webhook/i.test(text))).toEqual([]);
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
