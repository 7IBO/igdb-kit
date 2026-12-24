import { expect, test } from "bun:test";
import { checkState } from "./query";
import { pills } from "./select";
import { setsOf } from "./sets";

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

test("a list with a field missing is shown field by field", () => {
  const set = setsOf("games").find((x) => x.call === "ageRatingFields()");
  const s = state(["id", ...(set?.paths.slice(1) ?? [])]);
  if (!s) throw new Error("refused");
  expect(pills(s).map((p) => p.label)).toEqual([...(set?.paths.slice(1) ?? [])]);
});
