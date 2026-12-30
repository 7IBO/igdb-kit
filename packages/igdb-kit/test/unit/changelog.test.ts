import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "../../../..");
const read = (path: string) => readFileSync(join(root, path), "utf8").replace(/\r\n/g, "\n");

/** The changes of the changelog, then the ones waiting for their version: an empty changeset has none. */
const changes = [
  ...read("packages/igdb-kit/CHANGELOG.md")
    .split(/^- [0-9a-f]{7}: /m)
    .slice(1),
  ...readdirSync(join(root, ".changeset"))
    .filter((name) => name.endsWith(".md") && name !== "README.md")
    .map((name) =>
      read(`.changeset/${name}`)
        .replace(/^---\n(?:[\s\S]*?\n)?---\n/, "")
        .trim(),
    )
    .filter(Boolean),
];

describe("changelog", () => {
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
