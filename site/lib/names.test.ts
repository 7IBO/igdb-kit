import { expect, spyOn, test } from "bun:test";
import { apicalypseError, mockFetch, relationalFake } from "../../packages/igdb-kit/test/unit/helpers";
import { GET } from "../app/api/names/route";
import { closest, inSlugs, MOST_NAMES, type Named, typedFirst, within } from "./names";

const mario: Named[] = [
  { id: 845, name: "Mario" },
  { id: 24, name: "Mario Bros." },
  { id: 2685, name: "Mario Kart" },
  { id: 7056, name: "Super Mario Bros." },
];

test("the exact name comes first, then those that start with the text, then with a word", () => {
  const rows = [{ id: 1, name: "Supermario 128" }, ...mario.toReversed()];
  expect(closest(rows, "mario").map((r) => r.id)).toEqual([845, 2685, 24, 7056, 1]);
});

test("a longer text is read in an answer that held every name", () => {
  const answers = new Map([["franchises:mario", mario]]);
  expect(within("franchises", "mario k", answers)?.map((r) => r.id)).toEqual([2685]);
  expect(within("franchises", "mario party", answers)).toEqual([]);
});

test("it is asked again when the answer may have left names out", () => {
  const full = Array.from({ length: MOST_NAMES }, (_, id) => ({ id, name: `Mario ${id}` }));
  expect(within("franchises", "mario k", new Map([["franchises:mario", full]]))).toBeUndefined();
  // A search gives the best rows, however few.
  for (const table of ["games", "collections"])
    expect(within(table, "mario k", new Map([[`${table}:mario`, mario]]))).toBeUndefined();
  expect(within("companies", "mario k", new Map([["franchises:mario", mario]]))).toBeUndefined();
});

// Rows of IGDB, in its order.
const companies = [
  { id: 27, name: "Eidos Montréal", slug: "eidos-montreal" },
  { id: 1041, name: "Canal+ Multimédia", slug: "canal-plus-multimedia--1" },
  { id: 29039, name: "Canal+ Multimedia", slug: "canal-plus-multimedia" },
  { id: 32631, name: "Eidos Montreal", slug: "eidos-montreal--1" },
  { id: 35122, name: "Eidos-Montréal", slug: "eidos-montreal--2" },
  { id: 59515, name: "Canal 3", slug: "canal-3" },
  { id: 90001, name: "Canal", slug: "canal" },
  { id: 90002, name: "NG:DEV.TEAM", slug: "ng-dev-dot-team" },
];
const franchises = [
  { id: 43, name: "Dungeons & Dragons", slug: "dungeons-dragons" },
  { id: 48, name: "Fast & Furious", slug: "fast-furious" },
  { id: 857, name: "Tom Clancy’s", slug: "tom-clancys" },
  { id: 2818, name: "The Fast and the Furious", slug: "the-fast-and-the-furious" },
  { id: 2900, name: "Rocky", slug: "rocky" },
  { id: 2901, name: "Rocky Horror", slug: "rocky-horror" },
  { id: 2902, name: "Rocky and Bullwinkle", slug: "rocky-and-bullwinkle" },
];
const idsOf = (rows: Named[] | undefined) => rows?.map((r) => r.id);

test("a row is found by its address too, after the names that hold the text", () => {
  // As typed, then with an accent, then by the address alone.
  expect(idsOf(closest(companies, "eidos montreal"))).toEqual([32631, 27, 35122]);
  expect(idsOf(closest(companies, "Eidos-Montréal"))).toEqual([35122, 27, 32631]);
  expect(idsOf(closest(companies, "canal+ multimedia"))).toEqual([29039, 1041]);
  // Canal has no plus: its address starts the same once the sign is off.
  expect(idsOf(closest(companies.toReversed(), "canal+"))).toEqual([29039, 1041, 90001, 59515]);
  expect(idsOf(closest(companies, "ng-dev.team"))).toEqual([90002]);
  expect(idsOf(closest(companies, "canal plus"))).toEqual([1041, 29039]);
  expect(idsOf(closest(companies, "montreal"))).toEqual([27, 32631, 35122]);
  // The address of a second row of one name ends on a number.
  const engines = [
    { id: 179, name: "Ren'Py Visual Novel Engine", slug: "renpy-visual-novel-engine" },
    { id: 394, name: "renpy", slug: "renpy" },
    { id: 876, name: "Ren'Py", slug: "renpy--1" },
  ];
  expect(idsOf(closest(engines, "renpy"))).toEqual([394, 876, 179]);
  const skies = [
    { id: 1, name: "Superman's Sky", slug: "superman-s-sky" },
    { id: 2, name: "No Man's Sky", slug: "no-mans-sky" },
  ];
  expect(idsOf(closest(skies, "mans sky"))).toEqual([2, 1]);
});

test("a sign is a word in some addresses, and is left out of others", () => {
  for (const [name, slug] of [
    ["Sam & Max", "sam-and-max"],
    ["Hacker.exe", "hacker-dot-exe"],
    ["Run=Dim", "run-equals-dim"],
    ["Taito GM R&D Sect. #2", "taito-gm-r-and-d-sect-number-2"],
    ["Orange100%@Aitsuki", "orange100-percent-at-aitsuki"],
    ["Rosario + Vampire", "rosario-plus-vampire"],
    ["Fate/Extra", "fate-slash-extra"],
    ["Chibi * Devi!", "chibi-star-devi"],
  ] as const)
    expect([name, idsOf(closest([{ id: 1, name: "", slug }], name))]).toEqual([name, [1]]);
  const trip = [
    { id: 7268, name: "Akiba's Trip: Undead & Undressed", slug: "akiba-s-trip-undead-undressed" },
  ];
  expect(idsOf(closest(trip, "akibas trip undead and undressed"))).toEqual([7268]);
});

test('a text that stops at its "and" keeps the names that have it', () => {
  for (const text of ["rocky and", "rocky &"]) expect(idsOf(closest(franchises, text))).toEqual([2902]);
  for (const text of ["dungeons and", "Dungeons &"]) expect(idsOf(closest(franchises, text))).toEqual([43]);
  // Its name has an apostrophe that the text has not: its address tells.
  const beauty = [{ id: 1, name: "Disney's Beauty and the Beast", slug: "disneys-beauty-and-the-beast" }];
  expect(idsOf(closest(beauty, "disneys beauty and"))).toEqual([1]);
});

test("a search keeps its order, but for the name as typed", () => {
  const named = (names: string[]) => names.map((name, id) => ({ id, name }));
  const wars = named(["Star Wars: Battlefront II", "Star Wars Battlefront", "Star Wars Battlefront II"]);
  expect(idsOf(typedFirst(wars, "star wars battlefront ii"))).toEqual([2, 0, 1]);
  expect(idsOf(typedFirst(named(["Pokémon Snap", "Pokémon", "Pokemon"]), "pokemon"))).toEqual([2, 1, 0]);
});

test("a longer text keeps the names IGDB would answer with", () => {
  const answers = new Map<string, Named[]>([
    ["companies:eid", companies.filter((r) => r.slug.startsWith("eid"))],
    ["franchises:dungeons a", franchises.slice(0, 1)],
    ["franchises:assassins", []],
    ["franchises:rocky and", franchises.slice(-1)],
  ]);
  expect(idsOf(within("companies", "eidos m", answers))).toEqual([27, 32631, 35122]);
  expect(idsOf(within("companies", "eidos-montréal", answers))).toEqual([35122, 27, 32631]);
  expect(within("companies", "eidos x", answers)).toEqual([]);
  // Asked again when it can be in rows the shorter text did not ask for: "and" for a sign, an apostrophe.
  expect(within("franchises", "dungeons and dragons", answers)).toBeUndefined();
  expect(within("franchises", "assassins c", answers)).toBeUndefined();
  // The names alone answered "rocky and".
  expect(within("franchises", "rocky and b", answers)).toBeUndefined();
  answers.set("franchises:rocky", franchises.slice(-3));
  expect(idsOf(within("franchises", "rocky and", answers))).toEqual([2902]);
  expect(idsOf(within("franchises", "rocky and b", answers))).toEqual([2902]);
});

test("a text is looked for in the addresses of rows, as IGDB writes them", () => {
  const looked = {
    "Pokémon Écarlate": "pokemon-ecarlate",
    "Pokémon™ Snap": "pokemon-snap",
    "włatcy móch": "wlatcy-moch",
    "assassin’s c": "assassin%s-c",
    "assassin´s c": "assassin%s-c",
    "assassin‘s c": "assassin%s-c",
    "assassins c": "assassin%s-c",
    "dont starve": "don%t-starve",
    "brothers in arms hells highway": "brother%s-in-arm%s-hell%s-highway",
    "dungeons & dragons": "dungeon%s-%dragons",
    "dungeons and dragons": "dungeon%s-%dragons",
    "canal+ multimedia": "canal-%multimedia",
    "fate/stay night": "fate%stay-night",
    "yu gi oh!": "yu-gi-oh",
    "k on": "k-on",
    "- pokemon": "pokemon",
    "land of the dead": "land-of-the-dead",
    "and yet it moves": "and-yet-it-moves",
    // The second word is still to come.
    "rocky and": "rocky-%",
    "rocky &": "rocky-%",
    // The last word can still be typed.
    gas: "gas",
  };
  for (const [text, slug] of Object.entries(looked)) expect([text, inSlugs(text)]).toEqual([text, slug]);
  // Too short once bare, a letter that no address has, the word of a sign: it would be in too many.
  for (const text of ["c++", "a b", "a.b.c", "at & t", "ポケモン snap", "!!!", "plus", "plus &"])
    expect([text, inSlugs(text)]).toEqual([text, undefined]);
});

let visitors = 0;
/** What the docs server answers with, and what it asked IGDB for. */
async function names(query: string, igdb: ReturnType<typeof mockFetch>) {
  const network = spyOn(globalThis, "fetch").mockImplementation(igdb.fetch);
  // A visitor's key: the docs' own keeps its token for the tests of the other files.
  const headers = { "x-igdb-client-id": `names ${visitors++}`, "x-igdb-client-secret": "secret" };
  const request = new Request(`https://docs.test/api/names?${query}`, { headers });
  const answer = await GET(request).finally(() => network.mockRestore());
  // An error is never kept for the next visitors.
  expect([query, answer.headers.get("cache-control")?.includes("s-maxage=86400") ?? false]).toEqual([
    query,
    answer.ok,
  ]);
  return {
    status: answer.status,
    rows: (await answer.json()) as Named[],
    asked: igdb.calls.map(({ url, body }) => `${url} ${body}`).join("\n"),
  };
}

test("the docs server asks IGDB for names and addresses", async () => {
  const dungeons = await names(
    "endpoint=franchises&like=dungeons and dragons",
    relationalFake({ franchises }),
  );
  expect(dungeons.rows).toEqual(franchises.slice(0, 1));
  for (const where of [
    'name ~ "dungeons and dragons"* | slug ~ "dungeon%s-%dragons"*',
    'name ~ *"dungeons and dragons"* | slug ~ *"dungeon%s-%dragons"*',
  ])
    expect(dungeons.asked).toContain(`where ${where};`);
  // "The Fast and the Furious" answers the %, not what was typed.
  const fast = await names("endpoint=franchises&like=fast %26 furious", relationalFake({ franchises }));
  expect(idsOf(fast.rows)).toEqual([48]);
  const snap = await names("endpoint=franchises&like=ポケモン snap", relationalFake({ franchises }));
  expect(snap.asked).not.toContain("slug ~");
});

test("a text that IGDB's firewall takes for an attack is in no name", async () => {
  const forbidden = () => Response.json({ message: "Forbidden" }, { status: 403 });
  /** IGDB, which refuses a query that holds this: a tag, for its firewall. */
  const guarded = (tables: Parameters<typeof relationalFake>[0], held = /<\w+>/, refusal = forbidden) => {
    const igdb = relationalFake(tables);
    const fetch = (async (url: string, init?: RequestInit) =>
      held.test(`${init?.body}`) ? refusal() : igdb.fetch(url, init)) as typeof igdb.fetch;
    return { ...igdb, fetch };
  };
  const none = await names("endpoint=companies&like=<svg>", guarded({ companies }));
  expect([none.status, none.rows]).toEqual([200, []]);
  // The search by words sends no tag.
  const games = [{ id: 312687, name: "SVG-001 Puzzle", slug: "svg-001-puzzle" }];
  const found = await names("endpoint=games&like=<svg>", guarded({ games }));
  expect([found.status, idsOf(found.rows)]).toEqual([200, [312687]]);
  // A key that IGDB refuses for every row, or a query of the docs that is wrong, says nothing of the names.
  const wrong = () => apicalypseError(400, "Syntax Error");
  // The names that hold a text are read after igdb-kit's own search.
  const holding = guarded({ games }, /^fields name; where name ~/, wrong);
  for (const refused of [
    await names("endpoint=companies&like=nintendo", mockFetch(forbidden)),
    await names("endpoint=companies&like=nintendo", mockFetch(wrong)),
    await names("endpoint=games&like=puzzle", holding),
  ])
    expect(refused.status).toBe(502);
});

test("the docs server sends the closest names of all those IGDB has", async () => {
  const many = Array.from({ length: 300 }, (_, i) => ({
    id: i + 1,
    name: `Nintendo ${i}`,
    slug: `n-${i}`,
  }));
  const table = [
    ...many,
    { id: 400, slug: "nintendo-of-nowhere" },
    { id: 401, name: "Nintendo", slug: "nintendo" },
  ];
  const { rows } = await names("endpoint=companies&like=nintendo", relationalFake({ companies: table }));
  expect([rows.length, rows[0]?.name]).toEqual([MOST_NAMES, "Nintendo"]);
  const nowhere = await names("endpoint=companies&like=nintendo of", relationalFake({ companies: table }));
  expect(nowhere.rows).toEqual([]);
});

test("the games and the series come from igdb-kit's search, every kind of game included", async () => {
  const [main, dlc, expanded] = [0, 1, 10];
  const games = [
    { id: 1, name: "Star Wars: Battlefront II", game_type: main, total_rating_count: 900 },
    { id: 2, name: "Star Wars Battlefront II", game_type: main, total_rating_count: 3 },
    { id: 3, name: "Star Wars Battlefront II: Maps", game_type: dlc, total_rating_count: 2 },
    { id: 4, name: "Star Wars Battlefront II: Gold", game_type: expanded, version_parent: 1 },
  ];
  const tables = {
    games,
    themes: [{ id: 9, name: "Star Wars Battlefront II", slug: "star-wars-battlefront-ii" }],
    alternative_names: [1, 3, 4].map((game) => ({ id: game, name: `SWBF2 ${game}`, game })),
  };
  const found = await names("endpoint=games&like=star wars battlefront ii", relationalFake(tables));
  expect([idsOf(found.rows)?.[0], idsOf(found.rows)?.toSorted()]).toEqual([2, [1, 2, 3, 4]]);
  // By the names they have elsewhere.
  const known = await names("endpoint=games&like=swbf2", relationalFake(tables));
  expect(idsOf(known.rows)?.toSorted()).toEqual([1, 3, 4]);
  const collections = [{ id: 7, name: "Assassin's Creed", games: [1] }];
  const series = await names(
    "endpoint=collections&like=assassins creed",
    relationalFake({ collections, games }),
  );
  expect(series.rows).toEqual([{ id: 7, name: "Assassin's Creed" }]);
});

test("the games and the series that hold a text inside a word come after those of the search", async () => {
  const collections = [
    { id: 1, name: "Castlevania", games: [1] },
    { id: 4, name: "Vania's Way", games: [1] },
    ...Array.from({ length: 40 }, (_, i) => ({ id: 10 + i, name: `Blackjak Anthology ${i}`, games: [1] })),
    { id: 3, name: "Jak and Daxter", games: [1] },
  ];
  const games = [{ id: 1, name: "A game", game_type: 0 }];
  const ask = async (text: string) =>
    (await names(`endpoint=collections&like=${text}`, relationalFake({ collections, games }))).rows;
  expect(idsOf(await ask("vania"))).toEqual([4, 1]);
  // "jak an" is in the name of the others too: "Blackjak Anthology".
  const jak = await ask("jak an");
  expect([jak.length, jak[0]]).toEqual([MOST_NAMES, { id: 3, name: "Jak and Daxter" }]);
});

test("the docs server sends as many games as the form lists, in one request when the search finds them", async () => {
  const called = (name: string, from: number) =>
    Array.from({ length: 40 }, (_, i) => ({
      id: from + i,
      name: `${name} ${i}`,
      game_type: 0,
      total_rating_count: 100 - i,
    }));
  const known = { id: 99, name: "Super Mario 1", game_type: 0, total_rating_count: 5000 };
  const games = [...called("Mario", 1), ...called("Supermario", 41), known].reverse();
  const ask = (text: string) => names(`endpoint=games&like=${text}`, relationalFake({ games }));
  const { rows, asked } = await ask("mario 1");
  // After the name as typed, in the order of the search: how known they are.
  expect(idsOf(rows)?.slice(0, 3)).toEqual([2, 99, 11]);
  expect(idsOf(rows)?.at(-1)).toBeGreaterThan(41);
  expect(asked.match(/api\.igdb\.com/g)).toHaveLength(2);
  const full = await ask("mario");
  expect([full.rows.length, full.asked.match(/api\.igdb\.com/g)?.length]).toEqual([MOST_NAMES, 1]);
  // Inside a word, the best known first.
  expect(idsOf((await ask("permario")).rows)).toEqual(Array.from({ length: MOST_NAMES }, (_, i) => 41 + i));
});

test("the docs server names the rows of an answer, one with no name included", async () => {
  const covers = [{ id: 5, image_id: "co1", width: 600, height: 800 }, { id: 6 }, { id: 7, image_id: "co7" }];
  const { rows } = await names("endpoint=covers&ids=5,6,8", relationalFake({ covers }));
  expect(rows).toEqual([
    { id: 5, name: "co1", size: [600, 800] },
    { id: 6, name: "", size: undefined },
  ]);
});

test("the docs server says what it cannot read", async () => {
  const refused = () => mockFetch(() => apicalypseError(400, "Syntax Error"));
  expect((await names("endpoint=companies&like=nintendo", refused())).status).toBe(502);
  const tooLong = `endpoint=companies&like=${"nintendo".repeat(11)}`;
  for (const query of [
    "endpoint=nothing&like=nin",
    "endpoint=covers&like=co1",
    "endpoint=companies",
    tooLong,
  ])
    expect([query, (await names(query, refused())).status]).toEqual([query, 400]);
});
