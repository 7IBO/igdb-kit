import { describe, expect, test } from "bun:test";
import corrections from "../../codegen/field-corrections.json";
import { endpointNames, endpointSchema } from "../../src/schema";

const tables = endpointNames.map((name) => endpointSchema(name));

describe("field corrections", () => {
  test("each one is on the field it names, in place of the line of IGDB's docs", () => {
    const { _, ...lines } = corrections;
    // A field with its own line here does not take the one for every entity.
    const own = new Set(Object.values(lines).flatMap((ours) => Object.values(ours).flat()));
    const wrong: string[] = [];
    for (const [docs, ours] of Object.entries(lines))
      for (const [say, names] of Object.entries(ours) as [string, string[]][])
        for (const name of names) {
          const [entity, field] = name.split(".") as [string, string];
          const found = tables
            .filter((t) => entity === "*" || t.entity === entity)
            .filter((t) => entity !== "*" || !own.has(`${t.entity}.${field}`))
            .flatMap((t) => t.fields.filter((f) => f.name === field));
          if (!found.length) wrong.push(`${name}: no such field`);
          for (const f of found) {
            if (f.description === docs) wrong.push(`${name}: still IGDB's line`);
            else if (entity !== "*" && f.description !== say) wrong.push(`${name}: ${f.description}`);
          }
        }
    expect(wrong).toEqual([]);
  });
});
