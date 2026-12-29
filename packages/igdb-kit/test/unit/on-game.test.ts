import { describe, expect, test } from "bun:test";
import { and, Language, or } from "../../src";
import { onGame, rowsOfGames } from "../../src/query/on-game";
import type { ReleaseRow } from "../../src/query/releases";
import { mockFetch, testClient } from "./helpers";

const games = testClient(mockFetch(() => Response.json([])).fetch).games;
type Filter = Extract<Parameters<typeof games.where>[0], (...args: never[]) => unknown>;
/** The `where` that igdb-kit writes for this filter. */
const said = (filter: Filter) => games.where(filter).toApicalypse().slice("where ".length, -";".length);

describe("onGame()", () => {
  test("puts game. in front of each field, and leaves values as they are", () => {
    expect(onGame("rating >= 90")).toBe("game.rating >= 90");
    expect(onGame('rating = (1,2) & slug = "a & b = rating (1) \\" id"')).toBe(
      'game.rating = (1,2) & game.slug = "a & b = rating (1) \\" id"',
    );
    expect(onGame('name ~ *"zelda"* | first_release_date < -86400')).toBe(
      'game.name ~ *"zelda"* | game.first_release_date < -86400',
    );
    expect(onGame("platforms = [48,6] & platforms = {48} & cover != null")).toBe(
      "game.platforms = [48,6] & game.platforms = {48} & game.cover != null",
    );
  });

  test("keeps the rest of the text, so that IGDB refuses what it would have refused", () => {
    // Without its spaces, a list whose comma is missing would name another game.
    expect(onGame("platforms = (48 6)")).toBe("game.platforms = (48 6)");
    expect(onGame("genres != (4 8)  &rating>=90")).toBe(
      "(game.genres = null | game.genres != (4 8))  &game.rating>=90",
    );
    expect(onGame("rating >= 90 && themes = (1,)")).toBe("game.rating >= 90 && game.themes = (1,)");
    expect(onGame(" rating = 1 ")).toBe(" game.rating = 1 ");
  });

  test("the game's id is the row's own game: IGDB ignores a filter on the id of a relation", () => {
    expect(onGame("id = 1942 | id = (1,2)")).toBe("game = 1942 | game = (1,2)");
    expect(onGame("id != (1,2) & id >= 300 & rating > 1")).toBe(
      "game != (1,2) & game >= 300 & game.rating > 1",
    );
    expect(onGame("genres.id = 12")).toBeUndefined();
    expect(onGame("parent_game.id != 1942")).toBeUndefined();
  });

  test("follows one relation of the game, where a != asks for a row that differs", () => {
    expect(onGame('genres.slug = "shooter" & cover.width > 100')).toBe(
      'game.genres.slug = "shooter" & game.cover.width > 100',
    );
    expect(onGame("parent_game.rating != 80 & parent_game.rating != null")).toBe(
      "game.parent_game.rating != 80 & game.parent_game.rating != null",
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
    // Said among the values to leave out, the empty ones are not let in again.
    expect(onGame("rating_count != (80,null) & rating > 1")).toBe(
      "game.rating_count != (80,null) & game.rating > 1",
    );
    expect(onGame('version_title != ("null")')).toBe(
      '(game.version_title = null | game.version_title != ("null"))',
    );
  });

  test("says every filter that igdb-kit writes on a game's fields, and those of its relations", () => {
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
      (g) => and(g.genres.slug.notIn("a", "b"), g.parent_game.rating.ne(80), g.parent_game.genres.none(12)),
      (g) => or(g.developedBy(70, 37), g.supportsLanguage(Language.French, "audio"), g.playableTogether()),
      (g) => g.playableTogether({ platforms: [48, 6], players: 4 }),
      (g) => g.releasedIn({ platforms: 167, regions: 5, statuses: [6, null], from: "2026-01-01" }),
    ];
    for (const filter of filters) {
      const where = said(filter);
      const there = onGame(where);
      // No field is left without the word, and taking it away again gives the filter back.
      expect(there?.replace(/"(?:[^"\\]|\\.)*"/g, "")).not.toMatch(
        /(?<![\w.])(?!game(?:\.| )|(?:null|true)\b)[a-z]/,
      );
      const back = there
        ?.replace(/\((game\.\w+) = null \| \1 != ("(?:[^"\\]|\\.)*"|\([^)]*\)|[^)]*)\)/g, "$1 != $2")
        .replace(/\bgame\.(?=[\w.]+ (?:[=~<>]|!=))/g, "")
        .replace(/\bgame(?= (?:[=<>]|!=))/g, "id");
      expect(back).toBe(where);
    }
  });

  test("gives up two relations away, on an unknown field, or on a text it does not read", () => {
    for (const where of [
      "involved_companies.company.country = 840",
      "rating >= 90 & parent_game.cover.width > 100",
      "naem = 1",
      "naem.id = 1",
      "rating >= 89.5",
      "!(rating > 90)",
      "rating != ",
      "platforms != (48",
      'name = "open',
      "",
      "  ",
    ]) {
      expect([where, onGame(where)]).toEqual([where, undefined]);
    }
  });
});

describe("rowsOfGames()", () => {
  const dates = testClient(mockFetch(() => Response.json([])).fetch).release_dates.select("human", "game");
  const rowsOf = (query: Pick<typeof games, "state" | "pageRows">) => {
    const { rows, withGames } = rowsOfGames<ReleaseRow>(dates as never, query);
    return [rows.toApicalypse(), withGames?.toApicalypse()];
  };

  test("each row comes with its game as selected, of the games that pass", () => {
    expect(rowsOf(games.select("name", "cover.image_id").where((g) => g.rating.gte(90)))).toEqual([
      "fields human,game; where game.rating >= 90;",
      "fields human,game.name,game.cover.image_id; where game.rating >= 90;",
    ]);
    expect(rowsOf(games)).toEqual(["fields human,game;", "fields human,game.id;"]);
    expect(rowsOf(games.where(""))).toEqual(["fields human,game;", "fields human,game.id;"]);
  });

  test("the games are read on their own when the rows cannot carry them", () => {
    const filtered = "fields human,game; where game.rating >= 90;";
    const good = games.where((g) => g.rating.gte(90));
    expect(rowsOf(good.select("name", "summary").exclude("summary"))).toEqual([filtered, undefined]);
    expect(rowsOf(good.select("*", "cover.*", "videos.*"))).toEqual([filtered, undefined]);
    expect(rowsOf(good.search("zelda"))).toEqual(["fields human,game;", undefined]);
    expect(rowsOf(games.where((g) => g.involved_companies.company.country.eq(840)))).toEqual([
      "fields human,game;",
      undefined,
    ]);
  });

  test("a long filter, or a long selection, is not repeated with every page of rows", () => {
    const hidden = Array.from({ length: 400 }, (_, i) => 100_000 + i);
    expect(rowsOf(games.where((g) => g.id.notIn(...hidden)))).toEqual(["fields human,game;", undefined]);
    const [, carried] = rowsOf(games.where((g) => g.id.notIn(...hidden.slice(0, 250))));
    expect(carried).toStartWith("fields human,game.id; where game != (100000,100001,");
    // Short on games, long with the word before each field.
    const long = Array.from({ length: 120 }, () => "rating >= 90").join(" & ");
    expect(rowsOf(games.where(long))).toEqual(["fields human,game;", undefined]);
    // Light once igdb-kit has seen what these games weigh.
    const { state } = games
      .where("rating >= 90")
      .with({ fields: Array.from({ length: 100 }, () => "alternative_names.comment") });
    expect(rowsOf({ state, pageRows: () => 500 })).toEqual([
      "fields human,game; where game.rating >= 90;",
      undefined,
    ]);
  });
});
