import { describe, expect, test } from "bun:test";
import { type MatchInput, NotFoundError, or, QueryError } from "../../src";
import { relationalFake as fakeIgdb, testClient } from "./helpers";

type Row = Record<string, unknown> & { id: number };

const MARCH_2016 = 1458777600;
const MAY_2016 = 1463097600;
const DECEMBER_1993 = 755481600;

const games: Row[] = [
  {
    id: 1,
    name: "Dark Souls III",
    game_type: 0,
    platforms: [48, 6],
    release_dates: [101, 102],
    total_rating_count: 2000,
  },
  { id: 2, name: "Dark Souls III: Deluxe Edition", game_type: 0, version_parent: 1, platforms: [48] },
  { id: 3, name: "Doom", game_type: 0, platforms: [6], release_dates: [103], total_rating_count: 1000 },
  { id: 4, name: "Doom", game_type: 0, platforms: [48, 6], release_dates: [104], total_rating_count: 1954 },
  { id: 5, name: "Doom", game_type: 5, platforms: [6] },
  { id: 6, name: "Pokémon Sword", game_type: 0, platforms: [130] },
  { id: 7, name: "Final Fantasy VII", game_type: 0 },
  { id: 8, name: "The Witcher 3: Wild Hunt", game_type: 0, total_rating_count: 3000 },
  { id: 9, name: "The Witcher 3: Wild Hunt - Game of the Year Edition", game_type: 3, version_parent: 8 },
  { id: 10, name: "NieR: Automata", game_type: 0 },
  // A game, better known DLC and edition of the same name.
  { id: 11, name: "Zenith", game_type: 0 },
  { id: 12, name: "Zenith", game_type: 1, total_rating_count: 500 },
  { id: 13, name: "Zenith", game_type: 0, version_parent: 11, total_rating_count: 300 },
  { id: 14, name: "Culture Shock", slug: "culture-shock", game_type: 0 },
  { id: 15, name: "Sam & Max: Save the World - Episode 1: Culture Shock", game_type: 6 },
  { id: 16, name: "Nadir", game_type: 0, platforms: [6, 48], release_dates: [105, 106] },
  { id: 17, name: "Colony: The Return", game_type: 0, release_dates: [106] },
  { id: 998 }, // without a name
];
const tables = {
  games,
  alternative_names: [
    { id: 1, name: "Pokémon Épée", game: 6 },
    // A row of a deleted game: its game does not expand.
    { id: 2, name: "Doom", game: 999 },
    { id: 3, name: "Doom", game: 998 },
    { id: 4, name: "Wiedźmin 3: Dziki Gon", game: 8 },
    { id: 5, name: "Colony (1993) - History Edition", game: 17 },
  ],
  game_localizations: [{ id: 1, name: "ウィッチャー3 ワイルドハント", game: 8 }],
  release_dates: [
    { id: 101, date: MARCH_2016, platform: 48 },
    { id: 102, date: MARCH_2016, platform: 6 },
    { id: 103, date: DECEMBER_1993, platform: 6 },
    { id: 104, date: MAY_2016, platform: 48 },
    { id: 105, date: DECEMBER_1993, platform: 6 },
    { id: 106, date: MAY_2016, platform: 48 },
  ],
  platforms: [
    { id: 6, name: "PC (Microsoft Windows)", abbreviation: "PC" },
    { id: 48, name: "PlayStation 4", abbreviation: "PS4" },
    { id: 130, name: "Nintendo Switch", abbreviation: "Switch" },
  ],
};

function client() {
  const fake = fakeIgdb(tables);
  // match() awaits before its platform lookup reaches the batcher: a window wider than the 2 ms
  // default keeps that lookup in the batch the tests expect when parallel workers load the CPU.
  return { igdb: testClient(fake.fetch, { batchWindowMs: 20 }), calls: fake.calls };
}

/** Games that a filter tells apart, by platform or by the country of their company. */
function withFilter() {
  const fake = fakeIgdb({
    games: [
      { id: 1, name: "Persona 5", game_type: 0, platforms: [48], total_rating_count: 900 },
      { id: 2, name: "Persona 5 Royal", game_type: 0, platforms: [130] },
      { id: 3, name: "Champion Edition", game_type: 0, involved_companies: [1] },
      { id: 4, name: "Street: Fighter", game_type: 0, involved_companies: [2] },
    ],
    alternative_names: [
      { id: 1, name: "ペルソナ5", game: 1 },
      { id: 2, name: "Fighter", game: 3 },
      { id: 3, name: "Duel", game: 4 },
    ],
    game_localizations: [],
    involved_companies: [
      { id: 1, company: 1 },
      { id: 2, company: 2 },
    ],
    companies: [
      { id: 1, country: 840 },
      { id: 2, country: 392 },
    ],
  });
  return { igdb: testClient(fake.fetch, { batchWindowMs: 20 }), calls: fake.calls };
}

const summary = (matches: { game: { id: number }; score: number; matched: string; title: string }[]) =>
  matches.map(({ game, score, matched, title }) => ({ id: game.id, score, matched, title }));

describe("games.match()", () => {
  test("finds a store title despite trademark signs and case, with the selected fields only", async () => {
    const { igdb, calls } = client();
    const matches = await igdb.games
      .select("name")
      .match({ name: "DARK SOULS™ III", platforms: ["PS4"], year: 2016 });
    expect(matches[0]).toEqual({
      game: { id: 1, name: "Dark Souls III" },
      score: 1,
      title: "Dark Souls III",
      matched: "name",
    });
    expect(matches.map((m) => m.game.id)).toEqual([1]);
    // One multiquery. The rows read hold the name: no request for the candidates.
    expect(calls.map((call) => call.url.split("/v4/")[1])).toEqual(["multiquery"]);
    expect(calls[0]?.body.match(/query (\w+)/g)?.sort()).toEqual([
      "query alternative_names",
      "query game_localizations",
      "query games",
      "query platforms",
    ]);
    // Other fields are read for the candidates.
    const [withSummary] = await igdb.games.select("name", "summary").match({ name: "Dark Souls III" });
    expect(withSummary?.game).toEqual({ id: 1, name: "Dark Souls III" });
    expect(calls.at(-1)?.body).toBe("fields name,summary; where id = (1); limit 1;");
  });

  test("a title alone is one without a platform nor a year", async () => {
    const asked = async (input: string | MatchInput) => {
      const { igdb, calls } = client();
      const matches = await igdb.games.match(input);
      return { matches, bodies: calls.map((call) => call.body) };
    };
    // Found by its words, so with a score under 0.9.
    const alone = await asked("Wild Hunt");
    expect(alone.matches.map(({ game }) => game.id)).toEqual([8, 9]);
    expect(alone).toEqual(await asked({ name: "Wild Hunt" }));
  });

  test("titles asked at the same time share a request", async () => {
    const { igdb, calls } = client();
    const found = await Promise.all(
      ["DARK SOULS™ III", "Final Fantasy 7", "NieR:Automata"].map((name) => igdb.games.match({ name })),
    );
    expect(found.map(([best]) => [best?.game.id, best?.score])).toEqual([
      [1, 1],
      [7, 1],
      [10, 1],
    ]);
    expect(calls).toHaveLength(1);
  });

  test("asks for the games that hold the words when none has the title", async () => {
    const { igdb, calls } = client();
    expect(summary(await igdb.games.match({ name: "Wild Hunt" }))).toEqual([
      { id: 8, score: 0.8, matched: "name", title: "The Witcher 3: Wild Hunt" },
      { id: 9, score: 0.8, matched: "name", title: "The Witcher 3: Wild Hunt - Game of the Year Edition" },
    ]);
    expect(calls).toHaveLength(2);
    expect(await igdb.games.match({ name: "A Game That Nobody Made" })).toEqual([]);
    expect(calls).toHaveLength(4);
    // Without what the store adds, which no name holds.
    calls.splice(0);
    expect((await igdb.games.match({ name: "Wild Hunt - Digital Version" }))[0]?.score).toBe(0.784);
    expect(calls[1]?.body).not.toContain("digital");
    // A DLC that IGDB lacks is not its game.
    expect(await igdb.games.match({ name: "Dark Souls III - Season Pass" })).toEqual([]);
    // Nobody is typing a store's title: its last letter is not the start of "Wild".
    expect(await igdb.games.match({ name: "The Witcher: W", minScore: 0 })).toEqual([]);
    expect(await igdb.games.match({ name: "Sam an", minScore: 0 })).toEqual([]);
    expect(calls.at(-1)?.body).not.toContain('&"');
    // Part of a title in another language.
    expect(summary(await igdb.games.match({ name: "Dziki Gon" }))).toEqual([
      { id: 8, score: 0.776, matched: "alternative_name", title: "Wiedźmin 3: Dziki Gon" },
    ]);
  });

  test("so it does when a game only looks like the title, but not when the title is one with an edition", async () => {
    const { igdb, calls } = client();
    const found = await igdb.games.match({ name: "Episode 1 - Culture Shock" });
    expect(found.map(({ game, score }) => [game.id, score])).toEqual([
      [15, 0.8],
      [14, 0.6],
    ]);
    expect(calls.splice(0)).toHaveLength(2);
    expect((await igdb.games.match({ name: "NieR: Automata - Ultimate Edition" }))[0]?.score).toBe(0.95);
    expect(calls).toHaveLength(1);
  });

  test("reads enough games of one name to find the one on the platform", async () => {
    const memory = Array.from({ length: 50 }, (_, i) => ({
      id: i + 1,
      name: "Memory",
      game_type: 0,
      total_rating_count: 100 - i,
      platforms: [i === 49 ? 48 : 6],
    }));
    const igdb = testClient(fakeIgdb({ games: memory }).fetch);
    const [best] = await igdb.games.match({ name: "Memory", platforms: [48] });
    expect([best?.game.id, best?.score]).toEqual([50, 1]);
    // The best known fifty, when more have the name.
    const more = Array.from({ length: 60 }, (_, i) => ({ id: i + 1, name: "Memory", total_rating_count: i }));
    const [known] = await testClient(fakeIgdb({ games: more }).fetch).games.match({ name: "Memory" });
    expect(known?.game.id).toBe(60);
  });

  test("a word the title says twice, and the name once", async () => {
    const { igdb } = client();
    const [best] = await igdb.games.match({ name: "The Witcher 3 The Wild Hunt" });
    expect([best?.game.id, best?.score]).toEqual([8, 0.98]);
  });

  test("reads alternative and localized titles, sequel numerals and punctuation", async () => {
    const { igdb } = client();
    expect(summary(await igdb.games.match({ name: "Pokémon Épée" }))).toEqual([
      { id: 6, score: 0.97, matched: "alternative_name", title: "Pokémon Épée" },
    ]);
    expect(summary(await igdb.games.match({ name: "ウィッチャー3 ワイルドハント" }))).toEqual([
      { id: 8, score: 0.97, matched: "localized_name", title: "ウィッチャー3 ワイルドハント" },
    ]);
    expect(summary(await igdb.games.match({ name: "Final Fantasy 7" }))[0]).toEqual({
      id: 7,
      score: 1,
      matched: "name",
      title: "Final Fantasy VII",
    });
    expect((await igdb.games.match({ name: "NieR:Automata" }))[0]).toMatchObject({
      game: { id: 10 },
      score: 1,
    });
  });

  test("ranks an edition named by the title first, then the game without the edition", async () => {
    const { igdb } = client();
    const matches = await igdb.games.match({ name: "The Witcher® 3: Wild Hunt - GOTY Edition" });
    expect(summary(matches).slice(0, 2)).toEqual([
      { id: 9, score: 1, matched: "name", title: "The Witcher 3: Wild Hunt - Game of the Year Edition" },
      { id: 8, score: 0.95, matched: "name", title: "The Witcher 3: Wild Hunt" },
    ]);
  });

  test("platforms and year tell games of the same name apart", async () => {
    const { igdb } = client();
    // Without them, equal scores: the most rated first, the mod last.
    expect(summary(await igdb.games.match({ name: "DOOM" }))).toEqual([
      { id: 4, score: 1, matched: "name", title: "Doom" },
      { id: 3, score: 1, matched: "name", title: "Doom" },
      { id: 5, score: 0.9, matched: "name", title: "Doom" },
    ]);
    // The 1993 game, on PC only, falls under minScore.
    expect(summary(await igdb.games.match({ name: "DOOM", platforms: [48], year: 2016 }))).toEqual([
      { id: 4, score: 1, matched: "name", title: "Doom" },
      { id: 5, score: 0.567, matched: "name", title: "Doom" },
    ]);
    // A year apart, or a platform IGDB has no game on.
    const near = await igdb.games.match({ name: "Doom", platforms: ["PS4"], year: 2017, minScore: 0 });
    // PS4 a year apart; on PC only, mod without dates; on PC only, 1993.
    expect(summary(near).map((m) => [m.id, m.score])).toEqual([
      [4, 0.9],
      [5, 0.567],
      [3, 0.42],
    ]);
    // On PC in 1993, on PS4 in 2016.
    expect((await igdb.games.match({ name: "Nadir", platforms: ["PS4"], year: 1993 }))[0]?.score).toBe(0.6);
    // IGDB has no platform for it.
    expect((await igdb.games.match({ name: "Final Fantasy VII", platforms: ["PS4"] }))[0]?.score).toBe(0.9);
  });

  test("a game comes before an edition and a DLC of its name, however known they are", async () => {
    const { igdb } = client();
    expect((await igdb.games.match({ name: "Zenith" })).map((match) => match.game.id)).toEqual([11, 13, 12]);
  });

  test("so does the year in the title", async () => {
    const { igdb } = client();
    const best = async (name: string) => summary(await igdb.games.match({ name }))[0];
    expect(await best("DOOM (2016)")).toMatchObject({ id: 4, score: 0.95 });
    expect(await best("DOOM (1993)")).toMatchObject({ id: 3, score: 0.95 });
    // Before what the store adds too.
    expect(await best("DOOM (1993) (PS4)")).toMatchObject({ id: 3, score: 0.95 });
    expect(await best("DOOM (1993) - PC")).toMatchObject({ id: 3, score: 0.95 });
    expect(await best("DOOM (1993) - Gold Edition")).toMatchObject({ id: 3, score: 0.95 });
    expect(await best("DOOM [1993] Deluxe Edition")).toMatchObject({ id: 3, score: 0.95 });
    expect(await best("DOOM（1993）")).toMatchObject({ id: 3, score: 0.95 });
    // Not when it is part of a title of the game: this one came out in 2016.
    expect(await best("Colony (1993) - History Edition")).toMatchObject({ id: 17, score: 0.97 });
    expect((await igdb.games.match({ name: "Colony (1993) - History Edition", year: 1993 }))[0]?.score).toBe(
      0.582,
    );
    // The caller's year is the one that counts.
    expect((await igdb.games.match({ name: "DOOM (1993)", year: 2016 }))[0]?.game.id).toBe(4);
    // `platforms` does not change the year the title names: the first one, on any platform.
    expect((await igdb.games.match({ name: "Nadir (1993)", platforms: ["PS4"] }))[0]?.score).toBe(0.95);
  });

  test("the same title of a game whichever of them IGDB answers first", async () => {
    const mock = fakeIgdb({
      games: [{ id: 1, name: "Nadir" }],
      alternative_names: [{ id: 1, name: "Zenith", game: 1 }],
      game_localizations: [{ id: 1, name: "Zenith", game: 1 }],
    });
    for (const slow of ["alternative_names", "game_localizations"]) {
      const fetch = (async (url: string, init: RequestInit) => {
        if (url.endsWith(slow)) await Bun.sleep(5);
        return mock.fetch(url, init);
      }) as typeof globalThis.fetch;
      const [best] = await testClient(fetch, { multiquery: false }).games.match({ name: "Zenith" });
      expect(best).toMatchObject({ matched: "alternative_name", score: 0.97 });
    }
  });

  test("batch: false sends each question alone", async () => {
    const { igdb, calls } = client();
    await igdb.games.match({ name: "Wild Hunt" }).execute({ batch: false });
    expect(calls.some((call) => call.url.endsWith("/multiquery"))).toBe(false);
  });

  test("cache() keeps everything a title asked, the games found and those not", async () => {
    const fake = fakeIgdb(tables);
    // The names of cached queries are hashed first: a longer window keeps them in one request.
    const igdb = testClient(fake.fetch, { batchWindowMs: 50 });
    const cached = igdb.games.select("name", "summary").cache(60_000);
    for (const name of ["DARK SOULS™ III", "Wild Hunt", "A Game That Nobody Made"]) {
      const found = await cached.match({ name });
      expect(fake.calls.splice(0).length).toBeGreaterThan(0);
      expect(await cached.match({ name })).toEqual(found);
      expect(fake.calls).toEqual([]);
    }
    await igdb.games.match({ name: "DARK SOULS™ III" });
    expect(fake.calls).toHaveLength(1);
  });

  test("the query's where and limit apply", async () => {
    const { igdb, calls } = client();
    const mains = await igdb.games.where("game_type = 0").match({ name: "Doom" });
    expect(mains.map((m) => m.game.id)).toEqual([4, 3]);
    expect(calls.splice(0)).toHaveLength(1);
    // Names in the filter are ids in what is asked: one request for them, kept a day.
    const named = await igdb.games.where((g) => g.platforms.named("PS4")).match({ name: "Doom" });
    expect(named.map((m) => m.game.id)).toEqual([4]);
    expect(calls).toHaveLength(2);
    const first = await igdb.games.limit(1).match({ name: "Doom" });
    expect(first.map((m) => m.game.id)).toEqual([4]);
    // The best that passes the filter, not the best if it passes.
    const mod = await igdb.games.where("game_type = 5").limit(1).match({ name: "Doom" });
    expect(mod.map((m) => m.game.id)).toEqual([5]);
    expect(await igdb.games.limit(0).match({ name: "Doom" })).toEqual([]);
  });

  test("the games that look like the title when the filter refuses the one that has it", async () => {
    const { igdb, calls } = withFilter();
    const onSwitch = igdb.games.where("platforms = (130)");
    expect(summary(await onSwitch.match({ name: "Persona 5" }))).toEqual([
      { id: 2, score: 0.663, matched: "name", title: "Persona 5 Royal" },
    ]);
    expect(calls).toHaveLength(2);
    await igdb.games.where("platforms = (48) | platforms = (130)").match({ name: "Persona 5 Royal" });
    expect(calls.at(-1)?.body).toContain(") & (platforms = (48) | platforms = (130));");
    // So does the filter on a title of another language.
    expect(await onSwitch.match({ name: "ペルソナ5" })).toEqual([]);
  });

  test("a filter that only the games answer applies to those found by another title", async () => {
    const { igdb } = withFilter();
    const fromJapan = igdb.games.where("involved_companies.company.country = 392");
    // "Fighter" is another title of game 3, which is not from there, and the name of a part of game 4.
    expect((await fromJapan.match({ name: "Fighter" })).map((m) => m.game.id)).toEqual([4]);
    expect((await igdb.games.match({ name: "Fighter" })).map((m) => m.game.id)).toEqual([3]);
    // The first of the candidates is refused last: those behind it are read too.
    const { igdb: other, calls } = withFilter();
    const one = other.games.where("involved_companies.company.country = 392").limit(1);
    expect((await one.match({ name: "Fighter" })).map((m) => m.game.id)).toEqual([4]);
    expect(calls.splice(0)).toHaveLength(4);
    // Once the filter lets the title's game through, nothing more is asked.
    expect(summary(await one.match({ name: "Duel" }))).toEqual([
      { id: 4, score: 0.97, matched: "alternative_name", title: "Duel" },
    ]);
    expect(calls).toHaveLength(2);
  });

  test('a filter with an "or" keeps to the games that have the words', async () => {
    // Better known games of one of the platforms, more than a request returns.
    const others = Array.from({ length: 60 }, (_, i) => ({
      id: 100 + i,
      name: `Someone Else ${i}`,
      game_type: 0,
      platforms: [14],
      total_rating_count: 1000 + i,
    }));
    const lisa = { id: 1, name: "Lisa: The Painful", game_type: 0, platforms: [6], total_rating_count: 90 };
    const titles = [{ id: 1, name: "Lisa der Schmerz", game: 1 }];
    const fake = fakeIgdb({
      games: [...others, lisa],
      alternative_names: [
        ...others.map(({ id, name }) => ({ id: id + 1000, name: `Other ${name}`, game: id })),
        ...titles,
      ],
      game_localizations: [],
    });
    const igdb = testClient(fake.fetch, { batchWindowMs: 20 });
    const onEither = igdb.games.where((g) => or(g.platforms.any(6), g.platforms.any(14)));
    expect((await onEither.match({ name: "LISA" })).map((m) => m.game.id)).toEqual([1]);
    expect((await onEither.match({ name: "Schmerz" })).map((m) => m.title)).toEqual(["Lisa der Schmerz"]);
  });

  test("no more games than the limit, and no more read", async () => {
    const { igdb, calls } = client();
    const named = await igdb.games.select("name").limit(1).match({ name: "Doom" });
    expect(named.map((m) => m.game)).toEqual([{ id: 4, name: "Doom" }]);
    const first = igdb.games.select("name", "summary").limit(1);
    expect((await first.match({ name: "Doom" })).map((m) => m.game.id)).toEqual([4]);
    expect(calls.at(-1)?.body).toContain("where id = (4);");
    // With a filter that the last read applies, others are read in case it refuses the first.
    const ids = [3, 4, 5, 16, ...Array.from({ length: 500 }, (_, i) => 1000 + i)];
    const owned = first.where((g) => g.id.in(...ids));
    expect((await owned.match({ name: "Doom" })).map((m) => m.game.id)).toEqual([4]);
    // None is surely the one: the mod has no date.
    expect((await owned.match({ name: "Doom", year: 1970 })).map((m) => m.game.id)).toEqual([5]);
  });

  test("excluded fields are left out by IGDB, in a read of its own", async () => {
    const { igdb, calls } = client();
    await igdb.games.select("name", "platforms").exclude("platforms").match({ name: "Doom" });
    expect(calls.at(-1)?.body).toContain("exclude platforms;");
  });

  test("an empty filter is none", async () => {
    const { igdb } = client();
    expect((await igdb.games.where("").match({ name: "Nadir" })).map((m) => m.game.id)).toEqual([16]);
  });

  test("a long filter is asked of the best candidates alone", async () => {
    const { igdb, calls } = withFilter();
    const owned = [2, ...Array.from({ length: 500 }, (_, i) => 1000 + i)];
    const found = await igdb.games.where((g) => g.id.in(...owned)).match({ name: "Persona 5 Royal" });
    expect(found.map((m) => m.game.id)).toEqual([2]);
    expect(calls.splice(0).map(({ body }) => body.includes("1499"))).toEqual([false, true]);
    // The title's own game is not one of them: those that look like it are, and are looked for.
    const others = await igdb.games.where((g) => g.id.in(...owned)).match({ name: "Persona 5" });
    expect(summary(others)).toEqual([{ id: 2, score: 0.663, matched: "name", title: "Persona 5 Royal" }]);
    expect(calls.map(({ body }) => body.includes("1499"))).toEqual([false, true, false, true]);
  });

  test("rejects bad input", async () => {
    const { igdb } = client();
    await expect(igdb.games.match({ name: " " }).execute()).rejects.toThrow(QueryError);
    await expect(igdb.games.match({ name: "Doom", year: 2016.5 }).execute()).rejects.toThrow(QueryError);
    await expect(igdb.games.match({ name: "Doom", minScore: 2 }).execute()).rejects.toThrow(QueryError);
    await expect(igdb.games.match({ name: "Doom", platforms: [4.5] }).execute()).rejects.toThrow(QueryError);
    await expect(igdb.games.sort("name").match({ name: "Doom" }).execute()).rejects.toThrow(
      "match() ranks games by how well they match",
    );
    await expect(igdb.games.match({ name: "Doom", platforms: ["Dreamcast 2"] }).execute()).rejects.toThrow(
      NotFoundError,
    );
  });
});
