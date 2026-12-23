import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DEMOS, demoFor } from "./demos";

const blocks = (md: string) => [...md.matchAll(/```ts\n([\s\S]*?)```/g)].map(([, code = ""]) => code);
const DOCS = path.join(import.meta.dir, "../../packages/igdb-kit/docs");

test("a demo belongs to one block of the guides", () => {
  const guides = readdirSync(DOCS)
    .filter((f) => f.endsWith(".md"))
    .flatMap((f) => blocks(readFileSync(path.join(DOCS, f), "utf8")));
  const held = guides.map((code) => demoFor(code)).filter((d) => d !== undefined);
  expect(held.toSorted()).toEqual(Object.keys(DEMOS).toSorted());
});
