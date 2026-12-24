import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import neverFilled from "../../codegen/never-filled.json";
import { igdbMarkdown, withReplaced } from "../../scripts/igdb-md";
import { endpointNames, endpointSchema } from "../../src/schema";

// igdb.md is what an assistant reads instead of IGDB's docs: codegen writes it, and these tests hold
// what a reader counts on.
const root = join(import.meta.dir, "../..");
const text = readFileSync(join(root, "igdb.md"), "utf8");
const line = (endpoint: string) => new RegExp(`^- ${endpoint}: (.+)$`, "m").exec(text)?.[1] ?? "";

describe("igdb.md", () => {
  test("lists every endpoint, and each of its fields that hold something", () => {
    const empty = neverFilled as Record<string, Record<string, string | null> | undefined>;
    const common = ["id", "created_at", "updated_at", "checksum"];
    for (const endpoint of endpointNames) {
      const listed = line(endpoint)
        .split(", ")
        .map((f) => f.split(" ")[0]);
      const fields = endpointSchema(endpoint).fields.map((f) => f.name);
      expect(listed).toEqual(fields.filter((f) => !common.includes(f) && empty[endpoint]?.[f] === undefined));
    }
  });

  test("names the endpoint a relation leads to, and the ids of the fixed values", () => {
    expect(line("covers")).toContain("game → games,");
    expect(line("games")).toContain("genres → genres[]");
    expect(text).toContain(", 31 Adventure,");
    expect(text).toContain("167 PlayStation 5 (PS5)");
  });

  test("stays short enough to be read whole", () => {
    expect(text.length).toBeLessThan(40_000);
  });

  test("holds the language of the queries, without igdb-kit's way to write them", () => {
    const [, part = ""] = /\n## Write a query\n([\s\S]*?)\n## /.exec(text) ?? [];
    expect(part).toContain("| `platforms != (48,167)` | it is on neither, or has no platform |");
    expect(part).toContain("| `rating > 80 \\| hypes > 10` | at least one of the two is true |");
    expect(part).toContain("Fields and ids are in the lists at the end.");
    expect(part).not.toMatch(/igdb-kit|`g\.|raw-api\.md/);
  });

  test("leads to the guides from the package's root, and to no comment of the guide", () => {
    expect(text).toContain("](docs/compared.md)");
    expect(text).not.toContain("<!--");
  });
});

test("the guide's list of replaced fields is written between its two marks", () => {
  const guide =
    "# Raw API\n\n<!-- replaced-fields -->\nold\n<!-- /replaced-fields -->\n\n## In one file\n\nLast words\n";
  const replaced = { games: { category: "game_type", follows: null } };
  const written = withReplaced(guide, replaced);
  expect(written).toContain("| `games` | `category` is now `game_type`, `follows` is gone |");
  expect(written).not.toContain("old");
  expect(withReplaced(written, replaced)).toBe(written);
  expect(() => withReplaced("# Raw API\n", replaced)).toThrow("replaced-fields");
  // Its last section leads to igdb.md itself.
  const facts = { fields: {}, fixed: [], replaced, never: {}, closed: [] };
  const language = "# Apicalypse\n\n## A query\n\nParts.\n\n## Several queries at once\n\nTen.\n";
  expect(igdbMarkdown(written, language, facts)).not.toContain("Last words");
  expect(() => igdbMarkdown(written, "# Apicalypse\n", facts)).toThrow("lost its sections");
});
