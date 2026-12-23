import { expect, test } from "bun:test";
import { heldIn } from "./enums";
import { groupsOf, ordered, shared } from "./order";
import { allEndpoints, fields, relations } from "./schema";

const names = (e: string) => ordered(e).map((f) => f.name);

test("the order of a table holds each of its fields once", () => {
  for (const e of allEndpoints) {
    const own = fields(e).map((f) => f.name);
    expect([e, names(e).toSorted()]).toEqual([e, own.toSorted()]);
    const { own: groups, shared: common } = groupsOf(e);
    const shown = [...groups.flatMap((g) => g.fields), ...common].map((f) => f.name);
    expect([e, shown.toSorted()]).toEqual([e, own.toSorted()]);
  }
});

test("a table starts with what names its row, and ends with what every table has", () => {
  expect(names("companies").slice(0, 4)).toEqual(["name", "country", "logo", "status"]);
  expect(names("companies").slice(-6)).toEqual(["id", "slug", "url", "created_at", "updated_at", "checksum"]);
  // Where the address is what the row is about, it stands with its own fields.
  for (const e of ["websites", "covers", "external_games"]) expect([e, shared(e, "url")]).toEqual([e, false]);
  // Never filled, then the shared ones: the last thing read.
  const dates = names("release_dates");
  expect(dates.indexOf("d")).toBe(dates.indexOf("id") - 1);
});

test("how precise a date is stands after the date", () => {
  for (const e of allEndpoints) {
    const list = names(e);
    for (const [i, n] of list.entries())
      if (n.endsWith("_format") && list.includes(n.replace(/_format$/, "")))
        expect([e, list[i - 1]]).toEqual([e, n.replace(/_format$/, "")]);
  }
});

test("a short list of values is written in the field that holds it, once", async () => {
  const companies = await heldIn("companies");
  expect(companies.status).toEqual({
    name: "CompanyStatus",
    values: [
      ["Active", 0],
      ["Defunct", 1],
      ["Merged", 2],
      ["Renamed", 3],
    ],
  });
  expect(companies.change_date_format).toEqual({ as: "start_date_format" });
  // Nineteen services, two hundred platforms: their page has them.
  expect((await heldIn("games")).platforms).toBeUndefined();
  // Three lists IGDB has no table for.
  expect((await heldIn("award_categories")).voting_type).toEqual({
    name: "AwardCategoryVotingTypeEnum",
    values: [
      ["JURY", 1],
      ["PUBLIC", 2],
      ["JURY_AND_PUBLIC", 3],
    ],
  });
});

test("the links to a table leave out the search and what is never filled", () => {
  const { from, oneWay } = relations("companies");
  const said = (list: typeof from) => list.map((p) => `${p.table}.${p.field}`);
  expect(said(from)).toContain("game_engines.companies");
  expect(said(from).filter((p) => p.startsWith("search."))).toEqual([]);
  // A studio lists its games: that way is in its own fields.
  expect(said(oneWay)).not.toContain("games.involved_companies");
  expect(said(relations("platform_versions").from)).not.toContain(
    "platform_version_release_dates.platform_version",
  );
});
