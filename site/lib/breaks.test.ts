import { expect, test } from "bun:test";
import { breaks, inCode } from "./breaks";

test("a long name breaks between its words, and stays the same text", () => {
  for (const [name, parts] of [
    ["release_dates", ["release_", "dates"]],
    ["ExternalGameSource.EpicGamesStore", ["External", "Game", "Source", ".Epic", "Games", "Store"]],
    ["AgeRatingCategory.ESRB_RP", ["Age", "Rating", "Category", ".ESRB_", "RP"]],
    ["g.rating.gte(80)", ["g.rating", ".gte(", "80)"]],
    ["api.igdb.com/v4/games", ["api", ".igdb", ".com/", "v4/", "games"]],
    ["Turbografx16PCEngineCD", ["Turbografx16", "PC", "Engine", "CD"]],
    ["Watara/QuickShot", ["Watara/", "Quick", "Shot"]],
    ["121", ["121"]],
    ["popular()", ["popular()"]],
    // The spaces of a name are breaks enough: a bracket stays with its word.
    ["Game logo (white)", ["Game logo (white)"]],
  ] as const) {
    expect(breaks(name)).toEqual([...parts]);
    expect(breaks(name).join("")).toBe(name);
  }
});

test("a call breaks between its words, each bracket with the word beside it", () => {
  for (const [call, html] of [
    ["igdb-kit/game", '<code class="nb">igdb-kit/game</code>'],
    ["{ locale }", '<code class="nb">{ locale }</code>'],
    [
      "wikipediaLink(game, { locale })",
      '<code>wikipediaLink(game, <span class="nb">{ locale })</span></code>',
    ],
    [
      "bestLogo(logos, { on, fit: true })",
      '<code>bestLogo(logos, <span class="nb">{ on,</span> fit: <span class="nb">true })</span></code>',
    ],
    ["npx igdb-kit mcp", '<code>npx <span class="nb">igdb-kit</span> mcp</code>'],
    [
      'g.first_release_date.gte("2026-01-01")',
      '<code>g.first_<wbr>release_<wbr>date<wbr>.gte(<wbr><span class="nb">"2026-01-01")</span></code>',
    ],
    ["EP1805-PPSA12544_00-HKSILKSONGPS5000", "<code>EP1805-PPSA12544_<wbr>00-HKSILKSONGPS5000</code>"],
    [
      "igdb.covers.select(...coverFields())",
      "<code>igdb<wbr>.covers<wbr>.select(<wbr>...cover<wbr>Fields())</code>",
    ],
  ] as const) {
    expect(inCode(call)).toBe(html);
    expect(inCode(call).replace(/<[^>]+>/g, "")).toBe(call);
  }
});
