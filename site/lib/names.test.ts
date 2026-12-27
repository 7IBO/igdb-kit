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
];
const franchises = [
  { id: 43, name: "Dungeons & Dragons", slug: "dungeons-dragons" },
  { id: 48, name: "Fast & Furious", slug: "fast-furious" },
  { id: 857, name: "Tom Clancy’s", slug: "tom-clancys" },
  { id: 2818, name: "The Fast and the Furious", slug: "the-fast-and-the-furious" },
];
const idsOf = (rows: Named[] | undefined) => rows?.map((r) => r.id);

test("a row is found by its address too, after the names that hold the text", () => {
  // As typed, then with an accent, then by the address alone.
  expect(idsOf(closest(companies, "eidos montreal"))).toEqual([32631, 27, 35122]);
  expect(idsOf(closest(companies, "Eidos-Montréal"))).toEqual([35122, 27, 32631]);
  expect(idsOf(closest(companies, "canal+ multimedia"))).toEqual([29039, 1041]);
  // Canal 3 has no plus: it starts the same once the sign is off.
  expect(idsOf(closest(companies.toReversed(), "canal+"))).toEqual([29039, 1041, 59515]);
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
  ]);
  expect(idsOf(within("companies", "eidos m", answers))).toEqual([27, 32631, 35122]);
  expect(idsOf(within("companies", "eidos-montréal", answers))).toEqual([35122, 27, 32631]);
  expect(within("companies", "eidos x", answers)).toEqual([]);
  // Asked again when it can be in rows the shorter text did not ask for: "and" for a sign, an apostrophe.
  expect(within("franchises", "dungeons and dragons", answers)).toBeUndefined();
  expect(within("franchises", "assassins c", answers)).toBeUndefined();
});

test("a text is looked for in the addresses of rows, as IGDB writes them", () => {
  const looked = {
    "Pokémon Écarlate": "pokemon-ecarlate",
    "Pokémon™ Snap": "pokemon-snap",
    "włatcy móch": "wlatcy-moch",
    "assassin’s c": "assassin%s-c",
    "assassin´s c": "assassin%s-c",
    "assassins c": "assassin%s-c",
    "dont starve": "don%t-starve",
    "brothers in arms hells highway": "brother%s-in-arm%s-hell%s-highway",
    "dungeons & dragons": "dungeon%s-%dragons",
    "dungeons and dragons": "dungeon%s-%dragons",
    "canal+ multimedia": "canal-%multimedia",
    "fate/stay night": "fate%stay-night",
    // The last word can still be typed.
    gas: "gas",
  };
  for (const [text, slug] of Object.entries(looked)) expect([text, inSlugs(text)]).toEqual([text, slug]);
  // Too short once bare, a letter that no address has, the word of a sign: it would be in too many.
  for (const text of ["c++", "ポケモン snap", "!!!", "plus"])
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
  const found = await names("endpoint=games&like=star wars battlefront ii", relationalFake({ games }));
  expect([idsOf(found.rows)?.[0], idsOf(found.rows)?.toSorted()]).toEqual([2, [1, 2, 3, 4]]);
  const collections = [{ id: 7, name: "Assassin's Creed", games: [1] }];
  const series = await names(
    "endpoint=collections&like=assassins creed",
    relationalFake({ collections, games }),
  );
  expect(series.rows).toEqual([{ id: 7, name: "Assassin's Creed" }]);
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
  for (const query of ["endpoint=nothing&like=nin", "endpoint=covers&like=co1", "endpoint=companies"])
    expect([query, (await names(query, refused())).status]).toEqual([query, 400]);
});
