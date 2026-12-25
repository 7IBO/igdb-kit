import { expect, test } from "bun:test";
import { highlighter, inked } from "./code-block";
import { cuts } from "./hanging";

// Where a line may be cut: ¦ inside a name, ⟦ before what the next line holds
// whole, ‹ before what is never alone there.
const LINES: [string, string][] = [
  // An address starts a line, and goes on after a slash.
  ["ts", 'const res = await fetch(⟦"https://api¦.igdb¦.com/¦v4/¦games",‹ {'],
  ["sh", "curl -X POST https://api¦.igdb¦.com/¦v4/¦games‹ \\"],
  ["sh", "  -d client_secret=¦$TWITCH_CLIENT_SECRET‹ \\"],
  // A package stays with its "from", a short name with its call, a Map with its brackets.
  ["ts", 'import { WebsiteType } ⟦from "igdb-kit";'],
  ["ts", 'await igdb¦.games¦.select("name", "cover.image_id");'],
  ["ts", "const games = new Map<string, Game‹>();"],
  // A text goes to the next line whole while that line holds it. A longer one is cut at its spaces.
  ["ts", `if (!res¦.ok) throw new Error(⟦\`IGDB answered \${res¦.status}\`);`],
  ["json", '  "title": ⟦"The Witcher 3: Wild Hunt",'],
  ["ts", 'body: "fields name; where platforms = (167); limit 10;",'],
  // A path that no line holds is cut at its dots, any other one never.
  ["ts", '  ⟦"game_localizations¦.cover¦.image_id",'],
  ["apicalypse", "fields name, cover.image_id, ⟦external_games¦.external_game_source;"],
];
const seen = (html: string) =>
  html
    .replaceAll("<wbr>", "¦")
    .replaceAll('<span class="cs">', "⟦")
    .replaceAll('<span class="nb">', "‹")
    .replace(/<[^>]*>/g, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");

test("a line of code is cut where a reader would cut it", async () => {
  const h = await highlighter();
  for (const [lang, line] of LINES)
    expect(seen(cuts(inked(h, line.replace(/[¦⟦‹]/g, ""), lang)[0] as string, lang))).toBe(line);
});
