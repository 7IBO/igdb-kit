import { expect, spyOn, test } from "bun:test";
import { GET } from "../app/api/names/route";
import { closest, inSlugs, MOST_NAMES, type Named, within } from "./names";

const mario: Named[] = [
  { id: 845, name: "Mario" },
  { id: 24, name: "Mario Bros." },
  { id: 2685, name: "Mario Kart" },
  { id: 7056, name: "Super Mario Bros." },
];

test("the exact name comes first, then those that start with the text", () => {
  expect(closest([...mario].reverse(), "mario").map((r) => r.id)).toEqual([845, 2685, 24, 7056]);
});

test("a longer text is read in an answer that held every name", () => {
  const answers = new Map([["franchises:mario", mario]]);
  expect(within("franchises", "mario k", answers)?.map((r) => r.id)).toEqual([2685]);
  expect(within("franchises", "mario party", answers)).toEqual([]);
});

test("it is asked again when the answer may have left names out", () => {
  const full = Array.from({ length: MOST_NAMES }, (_, id) => ({ id, name: `Mario ${id}` }));
  expect(within("franchises", "mario k", new Map([["franchises:mario", full]]))).toBeUndefined();
  expect(within("games", "mario k", new Map([["games:mario", mario]]))).toBeUndefined();
  expect(within("companies", "mario k", new Map([["franchises:mario", mario]]))).toBeUndefined();
});

const pokemon: Named[] = [
  { id: 7219, name: "Pokémon: Detective Pikachu", slug: "pokemon-detective-pikachu" },
  { id: 314, name: "Pokémon", slug: "pokemon" },
  { id: 12, name: "The World of Pokemon", slug: "the-world-of-pokemon" },
];

test("a text without its accents or its punctuation ranks the same", () => {
  expect(closest(pokemon, "pokemon").map((r) => r.id)).toEqual([314, 7219, 12]);
  expect(closest(pokemon, "Pokemon detective").map((r) => r.id)[0]).toBe(7219);
  // As typed comes before the same address: C# and C++ share theirs.
  const c = ["C#", "C++"].map((name, id) => ({ id, name, slug: "c" }));
  expect(closest(c, "c++").map((r) => r.name)).toEqual(["C++", "C#"]);
});

test("a longer text keeps the names IGDB would answer with", () => {
  const answers = new Map([["franchises:poke", pokemon]]);
  expect(within("franchises", "pokemon det", answers)?.map((r) => r.id)).toEqual([7219]);
  expect(within("franchises", "pokemon: d", answers)?.map((r) => r.id)).toEqual([7219]);
  expect(within("franchises", "pokemon x", answers)).toEqual([]);
  // With "assassins" alone, those that IGDB writes assassin-s were not asked for.
  expect(within("franchises", "assassins c", new Map([["franchises:assassins", []]]))).toBeUndefined();
});

test("a text is looked for in the addresses of rows, as IGDB writes them", () => {
  expect(inSlugs("Pokémon Écarlate")).toEqual(["pokemon-ecarlate"]);
  expect(inSlugs("assassin’s c")).toEqual(["assassins-c", "assassin-s-c"]);
  expect(inSlugs("dont starve")).toEqual(["dont-starve", "don-t-starve"]);
  expect(inSlugs("Ratchet & Clank")).toEqual(["ratchet-and-clank", "ratchet-clank"]);
  // Too short once bare, or letters that no address has: it would be in too many.
  for (const text of ["c++", "ポケモン x", "!!!"]) expect(inSlugs(text)).toEqual([]);
});

test("the docs server asks IGDB for both", async () => {
  const asked: string[] = [];
  const fake = async (url: string | URL | Request, init?: RequestInit) => {
    if (String(url).includes("twitch"))
      return Response.json({ access_token: "token", expires_in: 5_000_000 });
    asked.push(String(init?.body));
    const result = pokemon.toReversed();
    const all = [0, 1].map((n) => ({ name: `q${n}`, result }));
    return Response.json(String(url).endsWith("/multiquery") ? all : result);
  };
  const network = spyOn(globalThis, "fetch").mockImplementation(fake as typeof fetch);
  // A visitor's key: the docs' own keeps its token for the tests of the other files.
  const headers = { "x-igdb-client-id": "names", "x-igdb-client-secret": "secret" };
  const from = "https://docs.test/api/names?endpoint=franchises&like=pokemon";
  const answer = await GET(new Request(from, { headers })).finally(() => network.mockRestore());
  expect(((await answer.json()) as Named[]).map((r) => r.id)).toEqual([314, 7219, 12]);
  expect(asked.join()).toContain('name ~ "pokemon"* | slug ~ "pokemon"*');
  expect(asked.join()).toContain('name ~ *"pokemon"* | slug ~ *"pokemon"*');
});
