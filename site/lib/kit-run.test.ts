// The Apicalypse the code tabs show is the site's; the one Try it sends is
// igdb-kit's (toRequest). They must be the same text for every operator.
import { expect, test } from "bun:test";
import { createIGDB } from "../../packages/igdb-kit/src/index.ts";
import { kitQuery } from "./kit-run";
import { apicalypse, type Cond, opsFor, type QueryState } from "./query";
import { fields } from "./schema";

const igdb = createIGDB({ clientId: "test", clientSecret: "test" });
const list = fields("games");
const field = (n: string) => list.find((f) => f.name === n);

const base: QueryState = {
  endpoint: "games",
  select: ["name", "cover.image_id"],
  where: [],
  sort: { field: "id", dir: "asc" },
  limit: 20,
  offset: 40,
  returns: "list",
};

const sample: Record<string, string[]> = {
  rating: ["80", "95"],
  name: ["Hades", "Celeste"],
  first_release_date: ["1483228800", "1514764800"],
  game_type: ["0", "8"],
  platforms: ["167", "130"],
  game_modes: ["1", "2"],
};

for (const name of Object.keys(sample)) {
  const f = field(name);
  if (!f) throw new Error(`games has no ${name}`);
  for (const op of opsFor(f)) {
    test(`${name} ${op}`, () => {
      const c: Cond = { id: 1, field: name, op, values: sample[name] ?? [] };
      const s = { ...base, where: [c] };
      expect(apicalypse(s, field)).toBe(kitQuery(igdb, s, field).toRequest().body.replace(/; /g, ";\n"));
    });
  }
}

test.each(["list", "first", "count", "total"] as const)("returns %s", (returns) => {
  const s = { ...base, returns };
  expect(apicalypse(s, field)).toBe(kitQuery(igdb, s, field).toRequest().body.replace(/; /g, ";\n"));
});
