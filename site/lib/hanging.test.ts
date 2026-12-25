import { expect, test } from "bun:test";
import { apicalypse, curlCode, fetchCode, kitCode } from "./code";
import { highlighter, inked } from "./code-block";
import { cuts, hanging } from "./hanging";
import { opening } from "./opens";
import { fieldOf } from "./schema";

// Where a line may be cut: ¦ inside a name, ⟦ before what the next line holds
// whole, ‹ before what is never alone there. The third is the line before it.
const LINES: [string, string, string?][] = [
  // An address starts a line, with the f of Python, and goes on after a slash.
  ["ts", 'const res = await fetch(⟦"https://api¦.igdb¦.com/¦v4/¦games",‹ {'],
  ["python", '  ⟦f"https://api¦.igdb¦.com/¦v4/¦{endpoint}",'],
  ["sh", "curl -X POST https://api¦.igdb¦.com/¦v4/¦games‹ \\"],
  ["sh", "  -d client_secret=¦$TWITCH_CLIENT_SECRET‹ \\"],
  // An option keeps its dashes, a package its "from", a short name its call, a Map its brackets.
  ["sh", "npx tsx ‹--env-file=.env index.mts"],
  ["ts", 'import { WebsiteType } ⟦from "igdb-kit";'],
  ["ts", 'await igdb¦.games¦.select("name", "cover.image_id");'],
  ["ts", "const games = new Map<string, Game‹>();"],
  ["ts", "const rows = (await res¦.json()) as { id: number; name: string‹ }[];"],
  // The signs that close a line stay with its last word, whatever their number.
  ["ts", "const edition = game¦?.version_parent‹ && {"],
  ["ts", "  platforms: row¦.platforms¦.flatMap((id) => byId¦.get(id)‹ ?? []),"],
  ["ts", "const rows = await ask<{ game: Game‹ }[]>("],
  // So does a short number, after a name that leaves it the room.
  ["ts", "  count: game¦⟦?.aggregated_rating_count ??‹ 0,"],
  ["ts", "    [PopularityType¦.Twitch24hrHoursWatched]: 0.5,"],
  // A long call is cut at its dots, then at its bracket, and process.env never.
  ["ts", "await igdb¦.games¦.findByExternalIds(¦ExternalGameSource¦.Steam, uids);"],
  ["ts", '⟦"Client-ID": process.env¦.TWITCH_CLIENT_ID,'],
  // A text goes to the next line whole while that line holds it. A longer one is cut at its spaces.
  ["ts", `if (!res¦.ok) throw new Error(⟦\`IGDB answered \${res¦.status}\`);`],
  ["json", '  "title": ⟦"The Witcher 3: Wild Hunt",'],
  ["ts", 'body: "fields name; where platforms = (167); limit 10;",'],
  ["ts", 'body: "fields name, ⟦external_games¦.external_game_source; limit 10;",'],
  // A path that no line holds is cut at its dots, any other one never. The longest names have a cut of their own.
  ["ts", '  ⟦"game_localizations¦.cover¦.image_id",'],
  ["ts", "const ratings = await igdb¦⟦.age_rating_content_¦descriptions"],
  ["apicalypse", "fields name, cover.image_id, ⟦external_games¦.external_game_source;"],
  ["ts", "fields name, cover.image_id, ⟦external_games¦.external_game_source;", "body: `"],
  // Further from the edge, a line holds less of it.
  ["ts", "        bundles.name, ⟦bundles¦.cover¦.image_id;", "body: `"],
  // The sign before a long path goes with it, and a long list is cut after a comma.
  ["apicalypse", "where platforms = (167) ⟦& external_games¦.external_game_source = (1);"],
  ["apicalypse", "where collection = (106,¦8993,¦9026,¦8988,¦6463,¦9849);"],
  ["apicalypse", "where game_type = (0,2,4,8,9,10,11);"],
  ["apicalypse", "where platforms = [130,¦48,¦49,¦167,¦169,¦14,¦39,¦3,¦14,¦9,¦12];"],
  // A letter is no sign, in any alphabet.
  ["ts", "Гарри Поттер и Дары Смерти, часть вторая", "body: `"],
];
const seen = (html: string) =>
  html
    .replaceAll("<wbr>", "¦")
    .replaceAll('<span class="cs">', "⟦")
    .replaceAll('<span class="nb">', "‹")
    .replace(/<[^>]*>/g, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");

test("a line of code is cut where a reader would cut it", async () => {
  const h = await highlighter();
  for (const [lang, line, before] of LINES) {
    const code = [before ?? [], line.replace(/[¦⟦‹]/g, "")].flat().join("\n");
    expect(seen(cuts(inked(h, code, lang).at(-1) as string, lang))).toBe(line);
  }
});

test("the codes of a search are drawn at each key, whatever its signs", () => {
  // A pattern that goes back over the same signs takes twice the time with each one more: hours at 40.
  const at = (path: string) => fieldOf("games", path);
  const counts = [...Array.from({ length: 20 }, (_, i) => 2 * i + 2), 193];
  const slow: string[] = [];
  for (const sign of ["-", " -", "Г", "Г ", "1", "1,", ".a", "a_", "&", "<", "$", "\\", "`", '"'])
    for (const count of counts) {
      // With a limit of one digit, a line ends on a short number, after all that is typed.
      const q = { ...opening("games"), limit: 5, search: `zelda (${sign.repeat(count).slice(0, 193)}` };
      const body = apicalypse(q, at);
      const from = performance.now();
      for (const code of [kitCode(q, at, () => null), fetchCode(q, body)]) hanging(code, "ts");
      hanging(body, "apicalypse");
      hanging(curlCode(q, body), "sh");
      if (performance.now() - from < 500) continue;
      slow.push(`${count} times ${sign}`);
      break;
    }
  expect(slow).toEqual([]);
});
