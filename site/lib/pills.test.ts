import { expect, test } from "bun:test";
import { kitCode } from "./code";
import { checkState } from "./query";
import { choose, pills } from "./select";
import { setOf, setsOf } from "./sets";

const state = (select: string[]) =>
  checkState({ endpoint: "games", select, where: [], sort: null, limit: 10, offset: 0, returns: "list" });

test("a list igdb-kit ships is one pill, and its fields come out together", () => {
  for (const set of setsOf("games")) {
    const s = state(["name", ...set.paths, "cover.image_id"]);
    if (!s) throw new Error(set.call);
    expect(pills(s).map((p) => p.label)).toEqual(["name", set.call, "cover.image_id"]);
    expect(pills(s)[1]?.paths).toEqual(set.paths);
  }
});

test("a list stays one pill when another field brings what it reads of the row itself", () => {
  const list = setOf("games", "multiplayer_modes")?.paths ?? [];
  expect(list).toContain("platforms");
  for (const other of ["platforms.abbreviation", "platforms.*", "*"]) {
    const s = state(choose(["name", other], list));
    if (!s) throw new Error(other);
    const names = other === "*" ? ["*"] : ["name", other];
    expect(pills(s).map((p) => p.label)).toEqual([...names, "multiplayerFields()"]);
    expect(
      kitCode(
        s,
        () => undefined,
        () => null,
      ),
    ).toContain("...multiplayerFields()");
    // It goes as it came, and leaves the other field.
    expect(choose(s.select, list)).toEqual(names);
  }
});

test("a list with a field missing is shown field by field", () => {
  const set = setsOf("games").find((x) => x.call === "ageRatingFields()");
  const s = state(["id", ...(set?.paths.slice(1) ?? [])]);
  if (!s) throw new Error("refused");
  expect(pills(s).map((p) => p.label)).toEqual([...(set?.paths.slice(1) ?? [])]);
});
