// The Apicalypse the code tabs show is the site's; the one Try it sends is
// igdb-kit's (toRequest). They must be the same text for every operator.
import { describe, expect, test } from "bun:test";
import { createIGDB } from "../../packages/igdb-kit/src/index.ts";
import { apicalypse, type Consts, constsOf, readable, sentCode } from "./code";
import { kitQuery } from "./kit-run";
import { opsFor } from "./ops";
import type { Cond, QueryState } from "./query";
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
      expect(apicalypse(s, field)).toBe(readable(kitQuery(igdb, s, field).toRequest().body));
    });
  }
}

test.each(["list", "first", "count", "total"] as const)("returns %s", (returns) => {
  const s = { ...base, returns };
  expect(apicalypse(s, field)).toBe(readable(kitQuery(igdb, s, field).toRequest().body));
});

test.each([
  ["franchises", ["The Legend of Zelda", "Mario"]],
  ["franchise", ["Zelda"]],
])("%s named", (name, values) => {
  const c: Cond = { id: 1, field: name, op: "named", values };
  const s = { ...base, where: [c] };
  expect(field(name)?.named).toBe(true);
  expect(apicalypse(s, field)).toBe(readable(kitQuery(igdb, s, field).toRequest().body));
});

test("reference tables are picked by name, not looked up", () => {
  expect(field("platforms")?.named).toBeUndefined();
  expect(field("game_type")?.named).toBeUndefined();
});

test("a field takes the enum of the table it points to", async () => {
  const consts = (await Bun.file(`${import.meta.dir}/../public/consts.json`).json()) as Consts;
  const constOf = constsOf(consts, field);
  expect(constOf("platforms", "167")).toEqual({ name: "Platform", key: "PlayStation5" });
  expect(constOf("game_type", "0")?.name).toBe("GameType");
  expect(constOf("rating", "90")).toBeNull();
  // Written in an address, these are the names of what every object holds.
  for (const name of ["constructor", "toString", "__proto__"]) {
    expect(constOf(name, "1")).toBeNull();
    expect(constOf("platforms", name)).toBeNull();
  }
});

describe("sentCode", () => {
  const sent = [
    { path: "franchises", body: 'fields id; where name ~ "The Witcher"; limit 500;', data: [{ id: 452 }] },
    { path: "games", body: "fields name; where franchises = (452); limit 10;", data: [] },
    { path: "games/count", body: "", data: { count: 3 } },
  ];
  test("fetch reads the ids of an earlier answer, not the ones tried", () => {
    const code = sentCode("fetch", sent);
    expect(code).toContain('where franchises = (${data1.map((r) => r.id).join(",")})');
    expect(code).not.toContain("(452)");
  });
  test("each request has its own names, and the words of a query stay as they are", () => {
    const hole = ["`$", "{x}`"].join("");
    const words = `fields id; search "big data res ${hole} \\\\ x"; limit 5;`;
    const fed = `fields url; where game = (7) & url ~ "data ${hole}"; limit 5;`;
    const code = sentCode("fetch", [
      { path: "games", body: words, data: [{ id: 7 }] },
      { path: "covers", body: fed, data: [] },
    ]);
    expect(code).toContain("const res1 = await fetch(");
    expect(code).toContain("const data2 = await res2.json();");
    const bodies = [...code.matchAll(/^ {2}body: (.*),$/gm)].map(
      (m) => new Function("data1", `return ${m[1]}`)([{ id: 7 }]) as string,
    );
    expect(bodies).toEqual([words, fed]);
  });
  test("Apicalypse has each request under where it goes, and no comment, which IGDB would answer beside the point", () => {
    expect(sentCode("apicalypse", sent)).toBe(`POST /franchises
fields id;
where name ~ "The Witcher";
limit 500;

POST /games
fields name;
where franchises = (452);
limit 10;

POST /games/count`);
  });
});
