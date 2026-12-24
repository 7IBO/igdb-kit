import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { and, createIGDB, or } from "../../src";

// docs/apicalypse.md sets each part and each filter of a query beside igdb-kit's: a pair is true only as
// long as igdb-kit writes the text beside it.
const page = readFileSync(join(import.meta.dir, "../../docs/apicalypse.md"), "utf8");
const igdb = createIGDB({ clientId: "id", accessToken: "token" });
const spaceless = (text: string) => text.replace(/\s+(?=(?:[^"]*"[^"]*")*[^"]*$)/g, "");

/** The first and the last column of a section's table, as code. */
function pairs(section: string): [string, string][] {
  const [, part = ""] = new RegExp(`\\n## ${section}\\n([\\s\\S]*?)\\n## `).exec(page) ?? [];
  return [...part.matchAll(/^\| `(.+?)` \|.*\| `([^`]+)` \|$/gm)].map(([, raw = "", kit = ""]) => [
    raw.replaceAll("\\|", "|"),
    kit,
  ]);
}

test("each part of the page is what igdb-kit's method writes", () => {
  const parts = pairs("Parts");
  expect(parts.length).toBe(7);
  for (const [raw, kit] of parts) {
    const query = new Function("games", `return games${kit}`)(
      kit.startsWith(".select") ? igdb.games : igdb.games.select("*"),
    );
    expect(spaceless(query.toApicalypse())).toContain(spaceless(raw));
  }
});

test("each filter of the page is what igdb-kit's condition writes", () => {
  const filters = pairs("Filters");
  expect(filters.length).toBe(14);
  for (const [raw, kit] of filters) {
    const query = igdb.games
      .select("name")
      .where((g) => new Function("g", "and", "or", `return ${kit}`)(g, and, or));
    // On a list, IGDB reads a number alone as the whole list: 48 as {48}.
    const sent = raw === "platforms = 48" ? "platforms = {48}" : raw;
    expect(spaceless(query.toApicalypse())).toContain(spaceless(`where ${sent};`));
  }
});
