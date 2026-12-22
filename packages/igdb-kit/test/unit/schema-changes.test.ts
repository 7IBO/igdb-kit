import { describe, expect, test } from "bun:test";
import {
  type Fields,
  fieldChanges,
  parseFields,
  parseRemoved,
  render,
  tableChanges,
  verdict,
} from "../../scripts/schema-changes";

const BEFORE: Fields = {
  games: {
    name: { type: "string", description: "The name" },
    status: { type: "integer", description: "The status" },
    follows: { type: "integer" },
    platforms: { type: "relation", endpoint: "platforms", array: true, description: "Platforms" },
  },
  old_things: { name: { type: "string" } },
};
const AFTER: Fields = {
  games: {
    name: { type: "string", description: "The game's name" },
    platforms: {
      type: "relation",
      endpoint: "platforms",
      array: true,
      description: "Platforms",
      deprecated: true,
    },
    game_status: { type: "relation", endpoint: "game_statuses", description: "The status of the game" },
  },
  awards: { id: { type: "integer" }, name: { type: "string" } },
};
const REMOVED = { games: { status: "game_status", follows: null } };

describe("schema changes", () => {
  test("reads the generated files", () => {
    const fields = `// Generated\nexport const fieldSchemas: Record<EndpointName, X> = {\n "games": {\n  "name": {\n   "type": "string"\n  }\n }\n};\n`;
    expect(parseFields(fields)).toEqual({ games: { name: { type: "string" } } });
    const schema = `export const removedFields: Record<string, Record<string, string | null>> = {
  Game: {category:"game_type",follows:null},
};

export const endpoints: Record<EndpointName, { entity: string; searchable: boolean }> = {
  games: { entity: "Game", searchable: true },
  search: { entity: "Search", searchable: false },
};
`;
    expect(parseRemoved(schema)).toEqual({ games: { category: "game_type", follows: null } });
  });

  test("lists what was added, changed, deprecated, replaced and removed", () => {
    expect(fieldChanges(BEFORE, AFTER, REMOVED)).toEqual([
      { path: "games.name", what: "changed", before: "The name", after: "The game's name" },
      { path: "games.platforms", what: "deprecated", after: "still accepted, tagged `@deprecated`" },
      {
        path: "games.game_status",
        what: "added",
        after: "relation to game_statuses: The status of the game",
      },
      { path: "games.status", what: "replaced", after: "`game_status`" },
      { path: "games.follows", what: "removed" },
      { path: "awards", what: "added", after: "new endpoint, 2 fields" },
      { path: "old_things", what: "removed", before: "endpoint" },
    ]);
  });

  test("says nothing when nothing changed", () => {
    expect(fieldChanges(BEFORE, BEFORE, {})).toEqual([]);
    expect(tableChanges({ genres: [{ id: 1, name: "RPG" }] }, { genres: [{ id: 1, name: "RPG" }] })).toEqual(
      [],
    );
  });

  test("lists the rows of the reference tables", () => {
    const before = {
      platforms: [
        { id: 6, name: "PC", abbreviation: "PC" },
        { id: 7, name: "Old" },
      ],
    };
    const after = {
      platforms: [
        { id: 6, name: "PC (Windows)", abbreviation: "PC" },
        { id: 9, name: "New" },
      ],
    };
    expect(tableChanges(before, after)).toEqual([
      "`platforms`: 6 was PC, PC, now PC (Windows), PC",
      "`platforms`: added 9, New",
      "`platforms`: removed 7, Old",
    ]);
  });

  test("puts the verdict in one sentence and in the title", () => {
    expect(verdict([], [], 1, {})).toEqual({
      sentence: "**No change to the API this week.** Only 1 new blog article, to read below.",
      title: "Update IGDB schema: no API change, 1 new blog article",
    });
    const changes = fieldChanges(BEFORE, AFTER, REMOVED);
    const { sentence, title } = verdict(changes, ["`genres`: added 9, Card"], 0, { unit: "failure" });
    expect(title).toBe("Update IGDB schema: 8 changes to the types (to fix)");
    expect(sentence).toContain("1 new endpoint, 1 new field, 1 field changed, 1 field deprecated");
    expect(sentence).toContain("a breaking change");
    expect(sentence).toContain("**To fix before merging: the unit tests fail.**");
  });

  test("shows a change with its value before and after", () => {
    const md = render(fieldChanges(BEFORE, AFTER, REMOVED), [], "**Verdict.**");
    expect(md).toContain("| `games.name` | The name | The game's name |");
    expect(md).toContain("- `games.status`, replaced by `game_status`");
    expect(md).toContain("- `old_things` (the whole endpoint)");
    expect(render([], [], "**No change.**")).toBe("**No change.**");
  });
});
