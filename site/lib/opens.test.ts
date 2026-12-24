import { expect, test } from "bun:test";
import { BY_HAND, filledOn, opening, opensOn, reached } from "./opens";
import { allEndpoints, fields } from "./schema";

const root = (p: string) => p.split(".")[0] as string;

test("every table opens on one to five of its own fields", () => {
  for (const e of allEndpoints) {
    const own = new Map(fields(e).map((f) => [f.name, f]));
    const got = opensOn(e);
    expect([e, got.length > 0 && got.length <= 5]).toEqual([e, true]);
    for (const p of got)
      expect([e, p, own.has(root(p)), own.get(root(p))?.deprecated]).toEqual([e, p, true, false]);
  }
});

test("no table opens on a field IGDB fills on fewer than one row in five", () => {
  // games keeps its rating: few games have one, all the first rows do.
  for (const e of allEndpoints.filter((x) => x !== "games"))
    for (const p of opensOn(e)) {
      const f = fields(e).find((x) => x.name === root(p));
      expect([e, p, !!f && filledOn(f) >= 0.2]).toEqual([e, p, true]);
    }
});

test("a table shown by hand still exists", () => {
  for (const e of Object.keys(BY_HAND)) expect(allEndpoints).toContain(e);
});

test("what a page's query reaches through a link comes with it, for the type drawn before a run", () => {
  expect(Object.keys(reached({ ...opening("games"), select: ["name", "cover.image_id"] }))).toEqual([
    "cover.id",
    "cover.image_id",
  ]);
  expect(Object.keys(reached({ ...opening("games"), select: ["cover.game.name"] }))).toEqual([
    "cover.id",
    "cover.game",
    "cover.game.id",
    "cover.game.name",
  ]);
  for (const e of allEndpoints) {
    const known = reached(opening(e));
    for (const p of opensOn(e).filter((x) => x.includes(".")))
      expect([e, Object.keys(known)]).toEqual([e, expect.arrayContaining([p])]);
  }
});
