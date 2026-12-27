import { describe, expect, test } from "bun:test";
import { GameType, QueryError, type SearchAllOptions, type SearchHit } from "../../src";
import { apicalypseError, type Call, mockFetch, relationalFake, testClient } from "./helpers";

const { MainGame, Mod, DLC, Expansion, Remake } = GameType;
const game = (id: number, name: string, total_rating_count?: number, more = {}) => ({
  id,
  name,
  game_type: MainGame,
  ...(total_rating_count === undefined ? {} : { total_rating_count }),
  ...more,
});

/** What IGDB held on 25/12/2026, in short. */
const tables = {
  games: [
    game(1942, "The Witcher 3: Wild Hunt", 5514, { cover: 89386, platforms: [130, 167] }),
    game(12503, "The Witcher 3: Wild Hunt - Hearts of Stone", 560, { game_type: Expansion }),
    game(80, "The Witcher 2: Assassins of Kings", 1486),
    game(1940, "The Witcher", 842),
    game(324505, "The Witcher IV", undefined, { hypes: 420 }),
    game(99, "Great Witcher"),
    game(500, "The Witcher 3: Better Trees", 3, { game_type: Mod }),
    game(501, "The Witcher 3: Wild Hunt - Complete Edition", 900, { version_parent: 1942 }),
    game(1020, "Grand Theft Auto V", 5053),
    game(732, "Grand Theft Auto: Vice City", 1904),
    game(427, "Final Fantasy VII", 1566),
    game(11169, "Final Fantasy VII Remake", 1050, { game_type: Remake }),
    game(207, "Crisis Core: Final Fantasy VII", 368),
    game(1877, "Cyberpunk 2077", 3024),
    game(1561, "Pokémon Red Version", 604),
    game(5546, "Assassin's Creed II", 2400),
    game(8263, "Assassin's Creed Syndicate", 1100),
    game(1050, "Doom Eternal", 1511),
    game(673, "Doom", 1012),
    game(674, "DOOM"),
    game(3000, "S.T.A.L.K.E.R. 2: Heart of Chornobyl", 260),
    game(3001, "F.E.A.R.", 430),
    game(7346, "The Legend of Zelda: Breath of the Wild", 3500),
    game(3002, "Counter-Strike: Global Offensive", 1300),
    game(3005, "Bridge Constructor Portal", 90),
    game(3006, "Ratchet & Clank", 300),
    game(3007, "Don't Starve", 700),
    game(3003, "ポケモン", 1),
    game(3004, "ボケモン", 100),
  ],
  alternative_names: [
    { id: 1, name: "GTA 5", game: 1020 },
    { id: 2, name: "GTA V", game: 1020 },
    { id: 3, name: "GTA Vice City", game: 732 },
    { id: 4, name: "Wiedźmin 3: Dziki Gon", game: 1942 },
    { id: 5, name: "Wiedźmin 3: Dziki Gon - Serca z kamienia", game: 12503 },
    { id: 6, name: "Wiedźmin 3 fan remake", game: 987654 }, // a game IGDB deleted
    { id: 7, name: "CSGO", game: 3002 },
    { id: 8, name: "AC2", game: 5546 },
    { id: 9, name: "STALKER 2", game: 3000 },
    { id: 10, name: "FEAR", game: 3001 },
  ],
  game_localizations: [{ id: 1, name: "ウィッチャー３ ワイルドハント", game: 1942 }],
  characters: [
    { id: 1453, name: "Geralt of Rivia", akas: ["White Wolf", "Gwynbleidd"], mug_shot: 7, games: [1942] },
    { id: 1454, name: "Witcher Student", games: [] },
    { id: 14390, name: "Zelda", mug_shot: 8 },
  ],
  collections: [
    { id: 62, name: "The Witcher", games: [1942, 80, 1940] },
    { id: 63, name: "Witcher fan games", games: [99] },
  ],
  platforms: [
    { id: 167, name: "PlayStation 5", abbreviation: "PS5" },
    { id: 130, name: "Nintendo Switch", abbreviation: "Switch", alternative_name: "NX" },
    { id: 46, name: "PlayStation Vita", alternative_name: "PS Vita" },
  ],
  themes: [{ id: 17, name: "Fantasy" }],
  search: [
    {
      id: 1,
      name: "The Legend of Zelda Breath of the Wild",
      alternative_name: "BotW ゼルダの伝説",
      game: 7346,
    },
    { id: 2, name: "PuzzleDazzle", alternative_name: "Botwin", game: 99 },
    { id: 3, name: "The Witcher 3 Wild Hunt", alternative_name: "Wiedźmin 3 Dziki Gon TW3", game: 1942 },
    { id: 4, name: "The Witcher", alternative_name: "", collection: 62 },
    { id: 5, name: "Gabe Witcher" }, // a person: IGDB gives nothing of it
    { id: 6, name: "Witcher fan series", collection: 987654 }, // a series IGDB deleted
    { id: 7, name: "Geralt of Rivia", alternative_name: "Gwynbleidd White Wolf Witcher", character: 1453 },
  ],
};

const client = () => {
  const mock = relationalFake(tables);
  return { igdb: testClient(mock.fetch), calls: mock.calls };
};
type Filter = NonNullable<NonNullable<SearchAllOptions["where"]>["game"]>;
const ids = (hits: readonly SearchHit[]) => hits.map((hit) => hit.id);
/** The endpoints asked, those of a multiquery one by one. */
const asked = (calls: Call[]) =>
  calls.splice(0).map(({ url, body }) =>
    url.endsWith("/multiquery")
      ? [...body.matchAll(/query (\S+) /g)]
          .map((block) => block[1])
          .sort()
          .join(" ")
      : url.split("/v4/")[1],
  );

describe("searchAll: what it finds", () => {
  const cases: [string, number[]][] = [
    ["witcher", [1942, 80, 1940, 12503, 324505, 99]], // the best known first
    ["the witcher", [1940, 1942, 80, 12503, 324505]], // a name that is the text
    ["cyberpu", [1877]], // a word being typed
    ["witcher 3", [1942, 12503]],
    ["witcher3", [1942, 12503]],
    ["witcher iii", [1942, 12503]],
    ["wild hunt witcher", [1942, 12503]], // in any order
    ["pokemon", [1561]], // an accent left out
    ["pokémon", [1561]],
    ["final fantasy 7", [427, 11169, 207]], // a number either way
    ["final fantasy vii", [427, 11169, 207]],
    ["final fantasy7", [427, 11169, 207]],
    ["final fantasy 7 rem", [11169]],
    ["gta 5", [1020]], // "gta v" is not the start of "GTA Vice City"
    ["gta v", [1020, 732]],
    ["ac 2", [5546]],
    ["cs go", [3002]],
    ["assassins creed", [5546, 8263]],
    ["assassin’s creed", [5546, 8263]],
    ["doom", [673, 1050, 674]], // the unknown DOOM after the games people know
    ["stalker 2", [3000]], // punctuation left out
    ["s.t.a.l.k.e.r. 2", [3000]],
    ["fear", [3001]],
    ["f.e.a.r.", [3001]],
    ["wiedźmin 3", [1942, 12503]], // another language
    ["wiedzmin 3", [1942, 12503]],
    ["ウィッチャー3", [1942]],
    ["ウィッチャー３", [1942]],
    ["ポケモン", [3003]], // kana keep their voicing marks
    ["ratchet and clank", [3006]],
    ["ratchet a", [3006]],
    ["ratchet &", [3006]],
    // None has it.
    ["witcher and", [1942, 80, 1940, 12503, 324505, 99]],
    ["csgo and", [3002]],
    ["ウィッチャー3 and", [1942]],
    ["dont starve", [3007]],
    ["the witcher 3 the wild hunt", [1942, 12503]], // a word typed twice
    ["zelda botw", [7346]], // two names of one game
    ["botw zelda", [7346]],
    ["zelda botw and", [7346]],
    ["bridge constructor", [3005]], // a word that JavaScript's objects hold
    ["wicther", []],
  ];
  for (const [term, expected] of cases)
    test(`"${term}"`, async () => {
      const { igdb } = client();
      expect(ids(await igdb.searchAll(term, { kinds: ["game"] }))).toEqual(expected);
    });

  test("every kind at once, by how known each is beside the games found", async () => {
    const { igdb } = client();
    const kinds = async (term: string) =>
      (await igdb.searchAll(term, { limit: 20 })).map((hit) => `${hit.kind} ${hit.id}`);
    expect(await kinds("the witcher")).toEqual([
      "game 1940",
      "game 1942",
      "game 80",
      "collection 62", // by its three known games
      "game 12503",
      "game 324505",
    ]);
    // A series and a character nobody knows are ranked like a game nobody knows: by their name, the shorter first.
    expect((await kinds("witcher")).slice(-3)).toEqual(["character 1454", "collection 63", "game 99"]);
    expect(await kinds("zelda")).toEqual(["character 14390", "game 7346"]);
    expect(await kinds("white wolf")).toEqual(["character 1453"]);
    expect(await kinds("ps5")).toEqual(["platform 167"]);
    expect(await kinds("nx")).toEqual(["platform 130"]);
    expect(await kinds("fantasy")).toEqual(["theme 17", "game 427", "game 11169", "game 207"]);
  });

  test("a series is as known as its games that people know, and a platform more than most games", async () => {
    const { fetch } = relationalFake({
      games: [
        ...[1, 2, 3].map((id) => game(id, `Zenith ${id}`, 30)),
        game(4, "Zenith Tales", 60),
        game(5, "Zenith Online", 19),
        game(6, "Switch", 300),
      ],
      collections: [
        { id: 62, name: "Zenith Saga", games: [1, 2, 3] },
        { id: 63, name: "Zenith Fans", games: [5] },
      ],
      platforms: [
        { id: 130, name: "Nintendo Switch", abbreviation: "Switch" },
        { id: 18, name: "Nintendo Entertainment System", alternative_name: "NES, Famicom / FC" },
      ],
    });
    const search = async (term: string) =>
      (await testClient(fetch).searchAll(term)).map((hit) => `${hit.kind} ${hit.id}`);
    expect(await search("zenith")).toEqual([
      "collection 62",
      "game 4",
      "game 1",
      "game 2",
      "game 3",
      "game 5",
      "collection 63",
    ]);
    expect(await search("switch")).toEqual(["platform 130", "game 6"]);
    const [nes] = await testClient(fetch).searchAll("famicom");
    expect(nes).toMatchObject({ id: 18, alternative_name: "Famicom" });
  });

  test("a name that is the text keeps the last place when better known games fill the others", async () => {
    const games = Array.from({ length: 12 }, (_, i) => game(i + 1, `Portal ${"I".repeat(i + 1)} saga`, 900));
    const { fetch } = relationalFake({ games: [...games, game(100, "Portal"), game(101, "PORTAL")] });
    const igdb = testClient(fetch);
    const found = async (limit: number) =>
      ids(await igdb.searchAll("portal", { kinds: ["game"], limit })).slice(-2);
    expect(await found(10)).toEqual([9, 100]);
    expect(await found(5)).toEqual([4, 100]);
    expect(await found(3)).toEqual([2, 3]); // too few places to give one away
  });

  test("a name counts for more than another name", async () => {
    const { fetch } = relationalFake({
      games: [game(1, "Nadir", 50), game(2, "Zenith", 50)],
      alternative_names: [{ id: 1, name: "Zenith", game: 1 }],
    });
    expect(ids(await testClient(fetch).searchAll("zenith", { kinds: ["game"] }))).toEqual([2, 1]);
  });

  test("a game people know is found however many names hold the text", async () => {
    const unknown = Array.from({ length: 600 }, (_, i) => i + 1);
    const { fetch } = relationalFake({
      games: [
        ...unknown.map((id) => game(id, `Portal ${id}`)),
        game(1000, "Portal Stories", 900),
        game(1001, "The Legend of Zelda", 900),
      ],
      alternative_names: [
        ...unknown.map((id) => ({ id, name: `Zelda no ${id}`, game: id })),
        { id: 1000, name: "Zelda no Densetsu", game: 1001 },
      ],
    });
    const search = async (term: string, limit: number) =>
      ids(await testClient(fetch).searchAll(term, { kinds: ["game"], limit }));
    expect(await search("portal", 1)).toEqual([1000]);
    expect(await search("zelda no", 1)).toEqual([1001]);
    expect(await search("zelda no", 200)).toHaveLength(200); // as many titles as hits asked for
  });

  test('so is one that holds the "and" typed, before any without', async () => {
    const others = Array.from({ length: 600 }, (_, i) => i + 1);
    const { fetch } = relationalFake({
      games: [
        ...others.map((id) => game(id, `Command ${id}`, 900)),
        ...others.map((id) => game(2000 + id, `Zone ${id}`)),
        game(1000, "Command & Conquer"),
        game(1001, "Command II", 900),
        game(1004, "Red Alert", 50_000),
        game(1002, "Command and Trees", 5000, { game_type: Mod }),
        game(1003, "Command and Gold", 5000, { version_parent: 1000 }),
      ],
      alternative_names: [
        ...others.map((id) => ({ id, name: `Command no ${id}`, game: 2000 + id })),
        { id: 1000, name: "Command & Destroy", game: 1001 },
        { id: 1001, name: "Command Alert", game: 1004 },
      ],
    });
    const search = async (where?: Filter) =>
      (
        await testClient(fetch).searchAll("command and", {
          kinds: ["game"],
          limit: 4,
          where: { game: where },
        })
      ).map((hit) => [hit.id, hit.alternative_name]);
    expect(await search()).toEqual([
      [1001, "Command & Destroy"],
      [1000, undefined],
      [1004, "Command Alert"],
      [1, undefined],
    ]);
    expect(await search((g) => g.total_rating_count.gte(900))).toEqual([
      [1001, "Command & Destroy"],
      [1004, "Command Alert"],
      [1, undefined],
      [2, undefined],
    ]);
  });

  test('a name that has an "&" is found in each table while an "an" is typed', async () => {
    const { fetch } = relationalFake({
      games: [game(1, "Storm & Fog"), game(2, "Zenith"), game(3, "Nadir", 50), game(4, "Apogee")],
      alternative_names: [
        { id: 1, name: "Storm & Fog", game: 2 },
        { id: 2, name: "Störm & Fog", game: 3 },
      ],
      game_localizations: [{ id: 1, name: "Storm & Fog", game: 4 }],
      characters: [{ id: 5, name: "Storm & Fog" }],
      collections: [{ id: 6, name: "Storm & Fog" }],
    });
    for (const term of ["storm an", "storm and"])
      expect(ids(await testClient(fetch).searchAll(term)).sort()).toEqual([1, 2, 3, 4, 5, 6]);
  });

  test('a name typed with a space too many or too few stays while an "and" is typed', async () => {
    const { fetch, calls } = relationalFake({
      games: [
        game(1, "Fireboy & Watergirl"),
        game(2, "Fire Boy"),
        game(3, "Fire", 900),
        game(4, "Spider-Man 2", 5),
      ],
      alternative_names: [{ id: 1, name: "Spiderman 2", game: 4 }],
    });
    for (const [term, found] of [
      ["fire boy", [2, 1]],
      ["fire boy a", [1]],
      ["fire boy an", [1]],
      ["fire boy and", [1, 2]],
      ["fire boy and w", [1]],
      ["spiderman", [4]],
      ["spiderman and", [4]],
    ] as const) {
      expect([term, ids(await testClient(fetch).searchAll(term))]).toEqual([term, [...found]]);
      expect(asked(calls)).toHaveLength(1);
    }
  });

  test("nor is one past the first titles, a character with a picture, or a game IGDB's index gives late", async () => {
    const others = Array.from({ length: 600 }, (_, i) => i + 1);
    const { fetch } = relationalFake({
      games: [...others.slice(0, 100).map((id) => game(id, `Portal ${id}`)), game(1000, "The Legend", 15)],
      alternative_names: [
        ...others.slice(0, 60).map((id) => ({ id, name: `Zelda no ${id}`, game: id })),
        { id: 1000, name: "Zelda no Densetsu", game: 1000 },
      ],
      characters: [
        ...others.map((id) => ({ id, name: `Zelda ${id}` })),
        { id: 1000, name: "Zelda of Hyrule", mug_shot: 8 },
      ],
      search: [...others.slice(0, 60), 1000].map((id) => ({
        id,
        name: "Portal",
        alternative_name: "BotW",
        game: id,
      })),
    });
    const first = async (term: string, kind: "game" | "character") =>
      (await testClient(fetch).searchAll(term, { kinds: [kind] }))[0]?.id;
    expect(await first("zelda no", "game")).toBe(1000);
    expect(await first("zelda", "character")).toBe(1000);
    expect(await first("zelda and", "character")).toBe(1000);
    expect(await first("portal botw", "game")).toBe(1000);
  });

  test("the same title of a game whichever of them IGDB answers first", async () => {
    const mock = relationalFake({
      games: [game(1, "Nadir", 50)],
      alternative_names: [{ id: 1, name: "Zenith One", game: 1 }],
      game_localizations: [{ id: 1, name: "Zenith Two", game: 1 }],
    });
    const found = async (slow: string) => {
      const fetch = (async (url: string, init: RequestInit) => {
        if (url.endsWith(slow)) await Bun.sleep(5);
        return mock.fetch(url, init);
      }) as typeof globalThis.fetch;
      return (await testClient(fetch, { multiquery: false }).searchAll("zenith", { kinds: ["game"] }))[0];
    };
    expect(await found("alternative_names")).toMatchObject({ alternative_name: "Zenith One" });
    expect(await found("game_localizations")).toMatchObject({ alternative_name: "Zenith One" });
  });
});

describe("searchAll: what it returns", () => {
  test("the fields selected, without those that rank, and the title that was found", async () => {
    const { igdb } = client();
    const [hit] = await igdb.searchAll("dziki gon", { select: { game: ["game_type"] } });
    expect(hit).toEqual({
      kind: "game",
      id: 1942,
      name: "The Witcher 3: Wild Hunt",
      alternative_name: "Wiedźmin 3: Dziki Gon",
      matched: "alternative_name",
      game: { id: 1942, name: "The Witcher 3: Wild Hunt", game_type: MainGame },
    });
    const [geralt] = await igdb.searchAll("gwynbleidd", { kinds: ["character"] });
    expect(geralt).toEqual({
      kind: "character",
      id: 1453,
      name: "Geralt of Rivia",
      alternative_name: "Gwynbleidd",
      matched: "alternative_name",
      character: { id: 1453, name: "Geralt of Rivia" },
    });
    // The rating stays when it is selected.
    const [pokemon] = await igdb.searchAll("pokemon", { select: { game: ["total_rating_count"] } });
    expect(pokemon?.kind === "game" && pokemon.game).toEqual({
      id: 1561,
      name: "Pokémon Red Version",
      total_rating_count: 604,
    });
    expect(pokemon).not.toHaveProperty("alternative_name");
    // Its other name is the text, and its name holds it: it is found by its name.
    const { fetch } = relationalFake({
      games: [game(1, "The Witcher 3")],
      alternative_names: [{ id: 1, name: "Witcher 3", game: 1 }],
    });
    const [witcher] = await testClient(fetch).searchAll("witcher 3", { kinds: ["game"] });
    expect(witcher).toEqual({
      kind: "game",
      id: 1,
      name: "The Witcher 3",
      matched: "name",
      game: { id: 1, name: "The Witcher 3" },
    });
    // Two of its names hold the text together: neither is "the" title.
    const [zelda] = await igdb.searchAll("zelda botw");
    expect(zelda).toMatchObject({ id: 7346, matched: "name" });
    expect(zelda).not.toHaveProperty("alternative_name");
    // Two of its other names do, and its own has none of the words.
    const village = relationalFake({
      games: [game(1, "Resident Evil Village", 900)],
      alternative_names: [
        { id: 1, name: "RE8", game: 1 },
        { id: 2, name: "Biohazard Village", game: 1 },
      ],
      search: [{ id: 1, name: "Resident Evil Village", alternative_name: "RE8 Biohazard Village", game: 1 }],
    });
    const [hit8] = await testClient(village.fetch).searchAll("re8 biohazard", { kinds: ["game"] });
    expect(hit8).toMatchObject({ matched: "alternative_name", alternative_name: "RE8 Biohazard Village" });
    // Which counts for less than a word of its own name.
    const nadir = relationalFake({
      games: [game(1, "Other", 50), game(2, "One Nadir", 50)],
      alternative_names: [],
      search: [
        { id: 1, name: "Other", alternative_name: "Nadir Zenith", game: 1 },
        { id: 2, name: "One Nadir", alternative_name: "Zenith", game: 2 },
      ],
    });
    expect(ids(await testClient(nadir.fetch).searchAll("nadir zenith", { kinds: ["game"] }))).toEqual([2, 1]);
  });

  test("mods, DLCs and editions are left out, unless asked for", async () => {
    const { igdb } = client();
    const search = async (options: object) =>
      ids(await igdb.searchAll("witcher 3", { kinds: ["game"], ...options }));
    expect(await search({})).toEqual([1942, 12503]);
    expect(await search({ includeEditions: true })).toEqual([1942, 501, 12503]);
    expect(await search({ gameTypes: Mod })).toEqual([500]);
    expect(await search({ gameTypes: [DLC, Mod] })).toEqual([500]);
    const all = { gameTypes: "all", includeEditions: true } as const;
    expect(await search(all)).toEqual([1942, 501, 12503, 500]);
    // The title of a game that IGDB deleted finds nothing.
    expect(ids(await igdb.searchAll("wiedźmin 3", { kinds: ["game"], ...all }))).toEqual([1942, 12503]);
  });

  test("alternativeTitles: false finds games by their name alone", async () => {
    const { igdb, calls } = client();
    const options = { kinds: ["game"], alternativeTitles: false } as const;
    expect(await igdb.searchAll("wiedźmin 3", options)).toEqual([]);
    expect(await igdb.searchAll("zelda botw", options)).toEqual([]);
    expect(asked(calls)).toEqual(["games", "games"]);
    const auto = await igdb.searchAll("wiedźmin 3", { kinds: ["game"], alternativeTitles: "auto" });
    expect(ids(auto)).toEqual([1942, 12503]);
  });
});

describe("searchAll: what it asks", () => {
  test("one multiquery, and only the kinds asked for", async () => {
    const { igdb, calls } = client();
    await igdb.searchAll("witcher 3");
    expect(asked(calls)).toEqual([
      "alternative_names alternative_names characters collections game_localizations games platforms themes",
    ]);
    await igdb.searchAll("rivia", { kinds: ["character"] });
    expect(asked(calls)).toEqual(["characters"]);
    // One word may be the whole name of a game past the 500 best known that hold it.
    await igdb.searchAll("witcher", { kinds: ["game"] });
    expect(asked(calls)).toEqual(["alternative_names alternative_names game_localizations games games"]);
    // Nothing holds both words: IGDB's index, which has every name of a game in one text.
    await igdb.searchAll("zelda botw", { kinds: ["game"] });
    expect(asked(calls)).toEqual(["alternative_names alternative_names game_localizations games", "search"]);
    await igdb.searchAll("wicther");
    expect(asked(calls)).toHaveLength(1);
    await igdb.searchAll("wicther and");
    expect(asked(calls)).toHaveLength(1);
    // Names with the "and" typed, and those without: IGDB takes ten queries at most in one request.
    await igdb.searchAll("witcher and");
    expect(asked(calls)).toEqual([
      "alternative_names alternative_names alternative_names characters collections game_localizations games games platforms themes",
    ]);
    // A client that sends its queries one by one still sends those of a search together.
    const alone = relationalFake(tables);
    await testClient(alone.fetch, { autoBatch: false }).searchAll("witcher 3", { kinds: ["game"] });
    expect(alone.calls).toHaveLength(1);
  });

  test("searches at once share one multiquery", async () => {
    const { igdb, calls } = client();
    const [a, b, c] = await Promise.all([
      igdb.searchAll("witcher 3", { kinds: ["game"] }),
      igdb.searchAll("witcher 3", { kinds: ["game"] }),
      igdb.searchAll("doom", { kinds: ["game"] }),
    ]);
    expect(ids(a)).toEqual([1942, 12503]);
    expect(b).toEqual(a);
    expect(ids(c)).toEqual([673, 1050, 674]);
    expect(asked(calls)).toHaveLength(1);
  });

  test("a heavy selection is read for the hits alone", async () => {
    const { igdb, calls } = client();
    const [hit] = await igdb.searchAll("witcher 3", { kinds: ["game"], limit: 1, select: { game: ["*"] } });
    expect(hit?.kind === "game" && hit.game).toEqual(tables.games[0] as never);
    const [ranking, reading] = calls;
    expect(ranking?.body).not.toContain("*,");
    expect(reading?.body).toStartWith("fields name,*; where id = (1942);");
    calls.splice(0);
    const relations = [
      "cover.url",
      "genres.name",
      "themes.name",
      "platforms.name",
      "franchises.name",
    ] as const;
    await igdb.searchAll("witcher 3", { kinds: ["game"], select: { game: relations } });
    expect(calls.splice(0)).toHaveLength(1);
    await igdb.searchAll("witcher 3", { kinds: ["game"], select: { game: [...relations, "keywords.name"] } });
    expect(calls.splice(0)).toHaveLength(2);
    // The ranking reads the ratings of a series' games: the selection has them its own way.
    const [series] = await igdb.searchAll("the witcher", {
      kinds: ["collection"],
      select: { collection: ["games.name"] },
    });
    expect(series?.kind === "collection" && series.collection.games?.[0]).toEqual({
      id: 1942,
      name: "The Witcher 3: Wild Hunt",
    });
    expect(asked(calls)).toEqual(["collections", "collections"]);
  });

  test("so is one that IGDB refuses for its size on every row ranked", async () => {
    const summary = "x".repeat(25_000);
    const { fetch, calls } = mockFetch(({ url, body }: Call) => {
      const limit = Number(/limit (\d+);/.exec(body)?.[1] ?? 10);
      if (body.includes("summary") && limit > 400)
        return apicalypseError(413, "Payload Too Large", "Response size exceeds maximum allowed");
      if (!url.endsWith("/games")) return Response.json([]);
      const row = { id: 7, name: "Zelda", ...(body.includes("summary") ? { summary } : {}) };
      return Response.json([row]);
    });
    const hits = await testClient(fetch).searchAll("zelda", {
      kinds: ["game"],
      select: { game: ["summary"] },
    });
    expect(hits[0]?.kind === "game" && hits[0].game).toEqual({ id: 7, name: "Zelda", summary });
    expect(calls.at(-1)?.body).toStartWith("fields name,summary; where id = (7);");
    // Another error is said at once.
    const refused = mockFetch(() => apicalypseError(400, "Syntax Error"));
    const search = testClient(refused.fetch).searchAll("zelda", { kinds: ["theme"] });
    await expect(search.execute()).rejects.toThrow("Syntax Error");
    expect(refused.calls).toHaveLength(1);
  });

  test("where.game filters the games and their titles, its names turned to ids first", async () => {
    const { igdb, calls } = client();
    const onSwitch = await igdb.searchAll("wiedźmin", {
      where: { game: (g) => g.platforms.named("Switch") },
    });
    expect(ids(onSwitch)).toEqual([1942]);
    const sent = calls.at(-1)?.body ?? "";
    expect(sent).toContain("& game_type = (0,2,4,8,9,10,11) & version_parent = null & (platforms = (130));");
    expect(sent.split("& (game.platforms = (130));")).toHaveLength(4); // in the three blocks of titles
    // An or() keeps its parentheses.
    const either = await igdb.searchAll("witcher", {
      kinds: ["game"],
      where: { game: (g) => g.total_rating_count.gte(5000).or(g.hypes.gte(400)) },
    });
    expect(ids(either)).toEqual([1942, 324505]);
  });

  test("a filter two relations away is asked of the games themselves", async () => {
    const { igdb, calls } = client();
    const fromPoland: Filter = (g) => g.involved_companies.company.country.eq(616);
    const where = { game: fromPoland };
    await igdb.searchAll("wiedźmin", { kinds: ["game"], where });
    // A title of a game that the filter refuses is found, then left out.
    const [ranking, reading] = calls.splice(0).map((call) => call.body);
    expect(ranking?.match(/involved_companies/g)).toHaveLength(2); // in both blocks of games
    expect(reading).toContain("(involved_companies.company.country = 616)) & (id = (1942,12503))");
    // Its place goes to the next one.
    const known = Array.from({ length: 40 }, (_, i) => i + 1);
    const next = relationalFake({
      games: [
        ...known.map((id) => game(id, `Known ${id}`, 900)),
        game(41, "Polish", 5, { involved_companies: [1] }),
      ],
      alternative_names: [...known, 41].map((id) => ({ id, name: "Wiedźmin", game: id })),
      involved_companies: [{ id: 1, company: 1 }],
      companies: [{ id: 1, country: 616 }],
    });
    const [polish] = await testClient(next.fetch).searchAll("wiedźmin", { kinds: ["game"], limit: 1, where });
    expect(polish?.id).toBe(41);
    await expect(igdb.searchAll("witcher", { where, order: "igdb" }).execute()).rejects.toThrow(
      "where.game reaches two relations away, which IGDB cannot filter in its own order: leave order out",
    );
  });

  test("a proxy that refuses multiqueries gets the same questions one by one, and so does batch: false", async () => {
    const mock = relationalFake(tables);
    const one = ["alternative_names", "alternative_names", "game_localizations", "games"];
    const igdb = testClient(mock.fetch, { multiquery: false });
    expect(ids(await igdb.searchAll("witcher 3", { kinds: ["game"] }))).toEqual([1942, 12503]);
    expect(asked(mock.calls).sort()).toEqual(one);
    const search = client();
    await search.igdb.searchAll("witcher 3", { kinds: ["game"] }).execute({ batch: false });
    expect(asked(search.calls).sort()).toEqual(one);
  });

  test("a text that no name holds finds nothing when a proxy keeps the search endpoint to itself", async () => {
    const answers = (status: number) =>
      mockFetch(({ url }) =>
        url.endsWith("/search") ? apicalypseError(status, "Not here") : Response.json([]),
      );
    const search = (status: number) =>
      testClient(answers(status).fetch)
        .searchAll("zelda botw", { kinds: ["game"] })
        .execute();
    expect(await search(404)).toEqual([]);
    await expect(search(400)).rejects.toThrow("Not here");
  });

  test("a very long text sends few letters", async () => {
    const { igdb, calls } = client();
    expect(await igdb.searchAll(`witcher ${"é".repeat(3000)} ${"a ".repeat(3000)}`)).toEqual([]);
    expect(calls.every((call) => call.body.length < 8000)).toBe(true);
  });
});

describe('searchAll with order: "igdb"', () => {
  test("one request on the search endpoint, in its order", async () => {
    const { igdb, calls } = client();
    const hits = await igdb.searchAll("witcher", { order: "igdb" });
    expect(hits).toEqual([
      {
        kind: "game",
        id: 1942,
        name: "The Witcher 3: Wild Hunt",
        alternative_name: "Wiedźmin 3 Dziki Gon TW3", // every other name IGDB indexed
        matched: "name",
        game: { id: 1942, name: "The Witcher 3: Wild Hunt" },
      },
      {
        kind: "collection",
        id: 62,
        name: "The Witcher",
        matched: "name",
        collection: { id: 62, name: "The Witcher" },
      },
      {
        kind: "character",
        id: 1453,
        name: "Geralt of Rivia",
        alternative_name: "Gwynbleidd White Wolf Witcher",
        matched: "alternative_name",
        character: { id: 1453, name: "Geralt of Rivia" },
      },
    ]);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.body).toBe(
      "fields name,alternative_name,game.name,character.name,collection.name,platform.name,theme.name; " +
        'search "witcher"; where (game != null & game.game_type = (0,2,4,8,9,10,11) & ' +
        "game.version_parent = null) | character != null | collection != null | platform != null | " +
        "theme != null; limit 10;",
    );
  });

  test("its filters", async () => {
    const { igdb, calls } = client();
    const body = async (options: object) => {
      await igdb.searchAll("witcher", { kinds: ["game"], order: "igdb", ...options });
      return calls.at(-1)?.body;
    };
    const all = { gameTypes: "all", includeEditions: true } as const;
    expect(await body({ ...all, limit: 3 })).toBe(
      'fields name,alternative_name,game.name; search "witcher"; where game != null; limit 3;',
    );
    expect(await body({ gameTypes: [Mod] })).toContain(
      "where (game != null & game.game_type = (5) & game.version_parent = null);",
    );
    expect(await body({ gameTypes: Mod, includeEditions: true })).toContain(
      "where (game != null & game.game_type = (5));",
    );
    const recentOrOnPC: Filter = (g) =>
      g.platforms.any(6).or(g.first_release_date.gte(new Date("2020-01-01T00:00Z")));
    expect(
      await body({
        ...all,
        where: { game: recentOrOnPC },
      }),
    ).toContain("where (game != null & (game.platforms = (6) | game.first_release_date >= 1577836800));");
  });

  test("the name of the index counts: it writes VII as 7", async () => {
    const { fetch } = relationalFake({
      games: [game(11, "Final Fantasy VII")],
      search: [{ id: 2, name: "Final Fantasy vii 7", alternative_name: "", game: 11 }],
    });
    const [hit] = await testClient(fetch).searchAll("Final Fantasy 7", { order: "igdb" });
    expect(hit).toMatchObject({ id: 11, matched: "name" });
    // Its own name answers, whatever the others do.
    const both = relationalFake({
      games: [game(1, "Zelda")],
      search: [{ id: 1, name: "Zelda", alternative_name: "Zelda One", game: 1 }],
    });
    const [zelda] = await testClient(both.fetch).searchAll("zelda", { order: "igdb" });
    expect(zelda).toMatchObject({ matched: "name", alternative_name: "Zelda One" });
    // An "and" typed last does not count.
    const other = relationalFake({
      games: [game(1, "Nadir")],
      search: [{ id: 1, name: "Nadir", alternative_name: "Zenith and Sun", game: 1 }],
    });
    const [nadir] = await testClient(other.fetch).searchAll("zenith and", { order: "igdb" });
    expect(nadir).toMatchObject({ matched: "alternative_name" });
    // IGDB also finds a text inside a word, which answers none of the names.
    const [inside] = await client().igdb.searchAll("azzle", { order: "igdb" });
    expect(inside).toMatchObject({ id: 99, alternative_name: "Botwin", matched: "name" });
  });
});

test("validates its options; a text without a word sends nothing", async () => {
  const { igdb, calls } = client();
  expect(await igdb.searchAll("  ")).toEqual([]);
  expect(await igdb.searchAll("!?…")).toEqual([]);
  const refused = (options: object) => expect(igdb.searchAll("x", options as never).execute()).rejects;
  await refused({ limit: 501 }).toThrow(QueryError);
  await refused({ limit: 0 }).toThrow(QueryError);
  await refused({ kinds: [] }).toThrow(/kinds/);
  await refused({ kinds: ["company"] }).toThrow(/kinds/);
  await refused({ gameTypes: [] }).toThrow(/gameTypes/);
  await refused({ maxRows: 0 }).toThrow(/maxRows/);
  await refused({ alternativeTitles: "yes" }).toThrow(/alternativeTitles/);
  await refused({ select: { game: ["nope"] } }).toThrow(/Unknown field "nope" on Game/);
  await refused({ where: { game: "platforms = (6)" } }).toThrow(/where.game must be a function/);
  await refused({ kinds: ["character"], where: { game: () => null } }).toThrow(/add "game" to kinds/);
  expect(calls).toHaveLength(0);
  // @ts-expect-error a company is not a kind
  igdb.searchAll("x", { kinds: ["company"] });
  // @ts-expect-error not an option's value
  igdb.searchAll("x", { alternativeTitles: "yes" });
  // @ts-expect-error unknown field
  igdb.searchAll("x", { select: { game: ["nope"] } });
});
