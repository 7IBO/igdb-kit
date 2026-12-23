import { expect, test } from "bun:test";
import { createIGDB } from "../../packages/igdb-kit/src/index.ts";
import { fieldAt, linksOf, mainField, type Schema, starSize } from "./links";
import { allEndpoints, fields } from "./schema";

const all = Object.fromEntries(allEndpoints.map((e) => [e, fields(e)])) as Schema;
// biome-ignore lint/suspicious/noExplicitAny: the tables are looked up by name
const igdb = createIGDB({ clientId: "test", clientSecret: "test" }) as any;

test("the first field offered for a link is one igdb-kit takes, and never an id", () => {
  const wrong: string[] = [];
  for (const e of allEndpoints)
    for (const f of all[e] ?? []) {
      if (!f.endpoint || f.deprecated) continue;
      const main = mainField(f.endpoint);
      try {
        igdb[e].select(`${f.name}.${main}`).toRequest();
      } catch (x) {
        wrong.push(`${e}.${f.name}.${main}: ${(x as Error).message}`);
      }
      const end = main === "*" ? null : fieldAt(all, f.endpoint, main);
      if (main !== "*" && (!end || end.endpoint || end.deprecated)) wrong.push(`${f.endpoint}: ${main}`);
    }
  expect([...new Set(wrong)]).toEqual([]);
});

test("a dotted path is read through its tables", () => {
  expect(fieldAt(all, "games", "involved_companies.company")?.endpoint).toBe("companies");
  expect(fieldAt(all, "games", "cover.nothing")).toBeUndefined();
  expect(linksOf(all, "games", "cover.image_type.")).toEqual([
    { prefix: "cover.", endpoint: "covers" },
    { prefix: "cover.image_type.", endpoint: "image_types" },
  ]);
  expect(starSize(all, "games").ids).toBeGreaterThan(30);
});
