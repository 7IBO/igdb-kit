import { describe, expect, test } from "bun:test";
import { and, or } from "../../src";
import { onGame } from "../../src/query/on-game";
import { mockFetch, testClient } from "./helpers";

const games = testClient(mockFetch(() => Response.json([])).fetch).games;
type Filter = Extract<Parameters<typeof games.where>[0], (...args: never[]) => unknown>;
/** The `where` that igdb-kit writes for this filter. */
const said = (filter: Filter) => games.where(filter).toApicalypse().slice("where ".length, -";".length);

describe("onGame()", () => {
  test("puts game. in front of each field, and leaves values as they are", () => {
    expect(onGame("rating >= 90")).toBe("game.rating >= 90");
    expect(onGame('id = (1,2) & slug = "a & b = rating (1) \\" id"')).toBe(
      'game.id = (1,2) & game.slug = "a & b = rating (1) \\" id"',
    );
    expect(onGame('name ~ *"zelda"* | first_release_date < -86400')).toBe(
      'game.name ~ *"zelda"* | game.first_release_date < -86400',
    );
    expect(onGame("platforms = [48,6] & platforms = {48} & cover != null")).toBe(
      "game.platforms = [48,6] & game.platforms = {48} & game.cover != null",
    );
  });

  test("a != keeps the games without the field, as it does on games", () => {
    expect(onGame("rating != 80")).toBe("(game.rating = null | game.rating != 80)");
    expect(onGame("(game_status != (0,4)) & rating > 1")).toBe(
      "((game.game_status = null | game.game_status != (0,4))) & game.rating > 1",
    );
    expect(onGame('name != *"mod"* & slug != "a"')).toBe(
      '(game.name = null | game.name != *"mod"*) & (game.slug = null | game.slug != "a")',
    );
    expect(onGame("platforms != [48,6]")).toBe("(game.platforms = null | game.platforms != [48,6])");
    expect(onGame("version_parent != null")).toBe("game.version_parent != null");
  });

  test("says every filter that igdb-kit writes on the games' own fields", () => {
    const filters: Filter[] = [
      (g) =>
        and(
          g.rating.notNull(),
          g.rating.eq(80),
          g.rating.ne(80),
          g.rating.in(80, 90),
          g.rating.notIn(80, 90),
        ),
      (g) => or(g.rating.gt(80), g.rating.gte(80), g.rating.lt(80), g.rating.lte(80), g.rating.isNull()),
      (g) =>
        and(g.first_release_date.between("2026-01-01", "2026-02-01"), g.first_release_date.ne("2026-01-15")),
      (g) =>
        and(g.name.eq("a"), g.name.eq("a", { caseSensitive: false }), g.name.ne("a"), g.slug.notIn("a", "b")),
      (g) =>
        and(
          g.name.startsWith("a"),
          g.name.endsWith("a"),
          g.name.contains('b "c" != (d) \\', { caseSensitive: true }),
        ),
      (g) =>
        and(g.platforms.any(48, 6), g.platforms.all(48, 6), g.platforms.none(48, 6), g.platforms.exactly(48)),
      (g) => and(or(g.id.in(1, 2), g.parent_game.eq(3)), g.themes.isNull()),
      (g) => g.mainGames(),
    ];
    for (const filter of filters) {
      const where = said(filter);
      const there = onGame(where);
      // No field is left without the word, and taking it away again gives the filter back.
      expect(there?.replace(/"(?:[^"\\]|\\.)*"/g, "")).not.toMatch(/(?<![\w.])(?!game\.|null\b)[a-z]/);
      const back = there
        ?.replace(/\((game\.\w+) = null \| \1 != ("(?:[^"\\]|\\.)*"|\([^)]*\)|[^)]*)\)/g, "$1 != $2")
        .replace(/\bgame\.(?=\w+ (?:[=~<>]|!=))/g, "");
      expect(back).toBe(where);
    }
  });

  test("gives up on a field of another table, an unknown one, or a text it does not read", () => {
    for (const where of [
      'genres.name = "Shooter"',
      "rating >= 90 & cover.width > 100",
      "naem = 1",
      "rating >= 89.5",
      "!(rating > 90)",
      "rating != ",
      "platforms != (48",
      'name = "open',
    ]) {
      expect([where, onGame(where)]).toEqual([where, undefined]);
    }
  });
});
