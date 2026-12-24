// A field and what it opens are one choice: IGDB gives a path one shape
// (forks with forks.* answers forks.* byte for byte).
import { expect, test } from "bun:test";
import { checkState, type FieldInfo, type Op, searchNote } from "./query";
import { asksAll, broughtBy, choose, pickField, slim } from "./select";

test("a linked field gives way to what is asked inside it", () => {
  expect(slim(["cover.image_type", "cover.image_type.name"])).toEqual(["cover.image_type.name"]);
  expect(slim(["forks.*", "forks", "forks.name", "forks.*"])).toEqual(["forks.*"]);
  expect(
    slim([
      "game_engines.companies",
      "game_engines.companies.developed.*",
      "game_engines.companies.developed",
    ]),
  ).toEqual(["game_engines.companies.developed.*"]);
});

test("a deeper path stays beside a star, which gives ids there", () => {
  const both = ["franchises.*", "franchises.games.name"];
  expect(slim(both)).toEqual(both);
  expect(slim(["*", "name", "cover.image_id"])).toEqual(["*", "cover.image_id"]);
  expect(slim(["cover.image_id", "cover_x"])).toEqual(["cover.image_id", "cover_x"]);
});

test("the menu puts a field in the place of what it brings", () => {
  expect(pickField(["name", "forks", "slug"], "forks.name")).toEqual(["name", "forks.name", "slug"]);
  expect(pickField(["forks.name", "forks.slug"], "forks.*")).toEqual(["forks.*"]);
  expect(pickField(["name", "forks.name", "slug", "forks.slug"], "forks")).toEqual(["name", "forks", "slug"]);
  expect(pickField(["forks.*"], "forks.name")).toEqual(["forks.*"]);
  expect(pickField(["name", "slug"], "name")).toEqual(["slug"]);
  expect(pickField(["name"], "slug")).toEqual(["name", "slug"]);
  expect(broughtBy(["cover.image_type.name"], "cover.image_type")).toBe("cover.image_type.name");
  expect(broughtBy(["cover.*"], "cover.url")).toBe("cover.*");
  expect(broughtBy(["cover.*"], "cover.*")).toBeNull();
});

test("a list goes in or out as a whole, and leaves the other fields where they are", () => {
  const family = ["dlcs", "remakes"];
  expect(choose(["slug", "remakes", "rating"], family)).toEqual(["slug", "remakes", "rating", "dlcs"]);
  expect(choose(["slug", "dlcs", "remakes", "rating"], family)).toEqual(["slug", "rating"]);
  // What another field brings is in already, and is not this list's to take out.
  expect(asksAll(["dlcs.name", "remakes"], family)).toBe(true);
  expect(choose(["dlcs.name", "remakes"], family)).toEqual(["dlcs.name"]);
  expect(choose(["*"], family)).toEqual(["*"]);
});

test("a link that asks for both opens with one", () => {
  const link = { endpoint: "games", select: ["forks", "forks.*"], where: [], sort: null, limit: 10 };
  expect(checkState({ ...link, offset: 0, returns: "list" })?.select).toEqual(["forks.*"]);
});

test("a search with a condition two links away says what IGDB does with it", () => {
  const list = (f: string) => ({ name: f, array: f === "platforms" }) as FieldInfo;
  const on = (field: string, search?: string, op: Op = "contains") =>
    searchNote({ search, where: [{ id: 1, field, op, values: ["Nintendo"] }] }, list);
  expect(on("rating", "zelda", "ne")).toContain("where rating is empty");
  expect(on("rating", undefined, "ne")).toBeNull();
  expect(on("platforms", "zelda", "notIn")).toBeNull();
  expect(on("involved_companies.company.name", "zelda")).toContain("Put it on involved_companies.company,");
  expect(on("involved_companies.company", "zelda")).toBeNull();
  expect(on("platforms.name", "zelda")).toBeNull();
  expect(on("involved_companies.company.name")).toBeNull();
});

test("igdb-kit's filters keep their one operator in a hand-written link", () => {
  const where = [
    { id: 1, field: "mainGames", op: "eq", values: [] },
    { id: 2, field: "rating", op: "gte", values: ["80"] },
  ];
  const link = {
    endpoint: "games",
    select: ["name"],
    where,
    sort: null,
    limit: 10,
    offset: 0,
    returns: "list",
  };
  expect(checkState(link)?.where.map((c) => c.op)).toEqual(["notNull", "gte"]);
});
