// A field and what it opens are one choice: IGDB gives a path one shape
// (checked on 23/12: forks with forks.* answers forks.* byte for byte).
import { expect, test } from "bun:test";
import { broughtBy, checkState, pickField, slim } from "./query";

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

test("a link that asks for both opens with one", () => {
  const link = { endpoint: "games", select: ["forks", "forks.*"], where: [], sort: null, limit: 10 };
  expect(checkState({ ...link, offset: 0, returns: "list" })?.select).toEqual(["forks.*"]);
});
