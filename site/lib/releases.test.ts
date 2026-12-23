import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { bumped, CHANGELOG_FILE, changesetOf, releasesOf } from "./releases";
import { KIT } from "./schema";

test("the changelog's versions come newest first, the docs' own at the top", async () => {
  const all = releasesOf(await readFile(CHANGELOG_FILE, "utf8"));
  expect(all[0]?.version).toBe(KIT.version);
  expect(all.length).toBeGreaterThan(20);
  expect(all.find((r) => r.version === "0.12.5")?.kind).toBe("Fixes");
  expect(all.find((r) => r.version === "0.12.0")?.kind).toBe("New");
});

test("a changeset gives its bump and its first words", () => {
  expect(changesetOf('---\n"igdb-kit": minor\n---\n\n`withCount()` says more: `offset`.\n')).toEqual({
    bump: "minor",
    said: "`withCount()` says more",
  });
  expect(changesetOf("# Changesets\n\nRun `bun changeset`.")).toBeNull();
});

test("the next version follows the largest change waiting", () => {
  expect(bumped("0.12.5", ["patch"])).toBe("0.12.6");
  expect(bumped("0.12.5", ["patch", "minor"])).toBe("0.13.0");
  expect(bumped("0.12.5", ["minor", "major"])).toBe("1.0.0");
});
