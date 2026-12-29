// What the menus say of a link before it is chosen, and igdb-kit's own field
// lists: the code shown must be the one that brings what the answer holds.
import { expect, test } from "bun:test";
import { ADVICE, counts, share } from "./advice";
import { gameGroups } from "./groups";
import { closest } from "./names";
import { allEndpoints, fieldOf, fields } from "./schema";
import { choose } from "./select";
import { setOf, setsOf } from "./sets";

test("every list holds fields IGDB has, through its own link", () => {
  for (const s of setsOf("games")) {
    expect(s.paths.length).toBeGreaterThan(1);
    for (const p of s.paths) expect([p, fieldOf("games", p)?.name]).toEqual([p, p.split(".").pop()]);
  }
  expect(setOf("games", "genres")).toBeUndefined();
  expect(setOf("covers", "websites")).toBeUndefined();
});

test("a list goes in and out of select as one choice", () => {
  const set = setOf("games", "websites")?.paths ?? [];
  const on = choose(["name", "websites"], set);
  expect(on).toEqual(["name", ...set]);
  expect(choose(on, set)).toEqual(["name"]);
  // Half chosen, it is completed, not taken out.
  expect(choose(["name", set[0] as string], set)).toEqual(["name", ...set]);
});

test("every advice is on a field IGDB has, and so is the one it names", () => {
  for (const [path, a] of Object.entries(ADVICE)) {
    const [endpoint, name] = path.split(".") as [string, string];
    expect([path, fieldOf(endpoint, name)?.name]).toEqual([path, name]);
    if (a.use) expect(fieldOf(endpoint, a.use)?.name).toBe(a.use);
  }
});

test("the counts are said when a field is often empty, or long", () => {
  expect(counts({ filled: [1348, 396735] }, "games")).toBe("Filled on 0.3% of games.");
  expect(counts({ filled: [390000, 396735], lists: [46, 2790, 60] }, "games")).toBe(
    "Often 46 per game, up to 2,790.",
  );
  expect(counts({ filled: [390000, 396735], lists: [2, 9, 2] }, "games")).toBeNull();
  expect([share(0, 10), share(1, 100000), share(9999, 10000), share(5, 5)]).toEqual([
    "0%",
    "less than 0.1%",
    "99%",
    "100%",
  ]);
});

test("a group names only fields of games, once each", () => {
  const all = gameGroups.flatMap(([, names]) => names);
  expect(new Set(all).size).toBe(all.length);
  for (const n of all) expect([n, fieldOf("games", n)?.name]).toEqual([n, n]);
});

test("the exact name comes first, whatever IGDB's order", () => {
  const names = ["Super Mario Bros.", "Mario Bros.", "Mario", "Mario Kart", "Amario"];
  const rows = names.map((name, id) => ({ id, name }));
  expect(closest(rows, "mario").map((r) => r.name)).toEqual([
    "Mario",
    "Mario Bros.",
    "Mario Kart",
    "Super Mario Bros.",
    "Amario",
  ]);
});

/** multiplayer() reads the platforms of the game too: a row that names none counts for them. */
const beside = (link: string, path: string) => link === "multiplayer_modes" && path === "platforms";

test("every list is made of fields IGDB has, at any depth", () => {
  const wrong: string[] = [];
  for (const e of allEndpoints)
    for (const f of fields(e)) {
      const set = f.endpoint && setOf(e, f.name);
      if (!set) continue;
      for (const p of set.paths)
        if (!fieldOf(e, p) || !(p.startsWith(`${f.name}.`) || beside(f.name, p))) wrong.push(`${e}: ${p}`);
      const deep = setOf(e, f.name, "a.b.");
      expect([deep?.call, deep?.paths[0]]).toEqual([undefined, `a.b.${set.paths[0]}`]);
    }
  expect(wrong).toEqual([]);
});
