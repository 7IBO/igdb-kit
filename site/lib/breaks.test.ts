import { expect, test } from "bun:test";
import { breaks } from "./breaks";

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
