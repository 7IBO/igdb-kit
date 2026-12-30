import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "../../../..");
const read = (path: string) => readFileSync(join(root, path), "utf8").replace(/\r\n/g, "\n");

/** A changeset names the version it asks for and says its change, or is empty and has neither. */
const SOUND = /^---\n"igdb-kit": (?:patch|minor|major)\n---\n\s*(?=\S)/;
const EMPTY = /^---\s*(?:\{\}\s*)?---\s*$/;
const waiting = readdirSync(join(root, ".changeset"))
  .filter((name) => name.endsWith(".md") && name !== "README.md")
  .map((name) => read(`.changeset/${name}`))
  .filter((text) => !EMPTY.test(text));

/** The changes of the changelog, then the ones waiting for their version. */
const changes = [
  ...read("packages/igdb-kit/CHANGELOG.md")
    .split(/^- [0-9a-f]{7}: /m)
    .slice(1),
  ...waiting.map((text) => text.replace(SOUND, "").trim()),
];

describe("changelog", () => {
  test("a changeset waiting for its version has one, and says something", () => {
    expect(waiting.filter((text) => !SOUND.test(text))).toEqual([]);
  });

  // The docs site lists these lines alone, folds what follows, and a click on the line opens it.
  test("a change opens on one short sentence with no link nor bold, its details after an empty line", () => {
    expect(changes.length).toBeGreaterThan(90);
    const wrong = changes.flatMap((change) => {
      const [line = "", next = ""] = change.split("\n");
      const said = line.trim();
      const plain = !/\]\(|\*\*/.test(said) && /[.)]$/.test(said);
      return said.split(/\s+/).length > 22 || !plain || next.trim() ? [said] : [];
    });
    expect(wrong).toEqual([]);
  });
});
