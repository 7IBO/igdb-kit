import { describe, expect, test } from "bun:test";
import { addressOf, asked, askedFor, askFor, type EnumUse } from "./address";
import type { QueryState } from "./query";

const query = (endpoint: string, more: Partial<QueryState> = {}): QueryState => ({
  endpoint,
  select: ["name"],
  where: [],
  sort: { field: "id", dir: "asc" },
  limit: 10,
  offset: 0,
  returns: "list",
  ...more,
});
const genre = (id: number, more: Partial<QueryState> = {}) =>
  query("games", { where: [{ id: 1, field: "genres", op: "any", values: [String(id)] }], ...more });

const genres: EnumUse = {
  values: [
    { key: "Shooter", id: 5, label: "Shooter" },
    { key: "Adventure", id: 31, label: "Adventure" },
  ],
  uses: [{ endpoint: "games", field: "genres", op: "any" }],
};
const page: [QueryState, ...QueryState[]] = [genre(5), query("genres")];
const games: [QueryState, ...QueryState[]] = [query("games")];
const at = (path: string) => new URL(path, "https://docs.test");
const path = (href: string) => decodeURIComponent(href.replace("https://docs.test", ""));

describe("a page with one query", () => {
  test("is bare for the query it opens on", () => {
    expect(asked(at("/reference/games"), games)).toEqual({
      s: query("games"),
      linked: false,
      refused: false,
    });
    expect(path(addressOf(at("/reference/games"), query("games"), games))).toBe("/reference/games");
  });

  test("holds what changes, and nothing of the form's own", () => {
    const s = query("games", {
      limit: 20,
      where: [
        { id: 104, field: "rating", op: "gte", values: ["80"] },
        { id: 105, field: "", op: "eq", values: [] },
      ],
    });
    const href = addressOf(at("/reference/games#fields"), s, games);
    expect(path(href)).toBe(
      '/reference/games?q={"where":[{"field":"rating","op":"gte","values":["80"]}],"limit":20}#fields',
    );
    expect(asked(new URL(href), games)).toMatchObject({ linked: true, s: { limit: 20 } });
  });

  test("says when the address cannot be read", () => {
    for (const q of ['{"limit":', "5", "[]", '{"limit":-1}', '{"endpoint":"covers"}'])
      expect([q, asked(at(`/reference/games?q=${encodeURIComponent(q)}`), games)]).toEqual([
        q,
        { s: query("games"), linked: false, refused: true },
      ]);
  });
});

describe("the page of an enum", () => {
  test("opens on the rows that hold its first value, or the one of the anchor", () => {
    expect(asked(at("/reference/genres"), page, genres).s).toEqual(genre(5));
    expect(asked(at("/reference/genres#Adventure"), page, genres).s).toEqual(genre(31));
    // A field or a part of the page is no value, nor an address cut in the middle of a code.
    for (const part of ["field-slug", "%", "%E0%A4%A"])
      expect(asked(at(`/reference/genres#${part}`), page, genres).s).toEqual(genre(5));
  });

  test("keeps the value in the anchor and the rest in q", () => {
    const from = at("/reference/genres");
    expect(path(addressOf(from, genre(5), page, genres))).toBe("/reference/genres");
    expect(path(addressOf(from, genre(31), page, genres))).toBe("/reference/genres#Adventure");
    expect(path(addressOf(at("/reference/genres#Adventure"), genre(5), page, genres))).toBe(
      "/reference/genres#Shooter",
    );
    expect(path(addressOf(at("/reference/genres#Shooter"), genre(5), page, genres))).toBe(
      "/reference/genres#Shooter",
    );
    expect(path(addressOf(from, genre(31, { limit: 5 }), page, genres))).toBe(
      '/reference/genres?q={"limit":5,"endpoint":"games"}#Adventure',
    );
  });

  test("drops the anchor when the query asks for several values, or for none", () => {
    const from = at("/reference/genres#Adventure");
    const two = genre(5, { where: [{ id: 1, field: "genres", op: "any", values: ["5", "31"] }] });
    expect(path(addressOf(from, two, page, genres))).toBe(
      '/reference/genres?q={"where":[{"field":"genres","op":"any","values":["5","31"]}],"endpoint":"games"}',
    );
    expect(askedFor(two, genres)).toEqual([5, 31]);
    expect(path(addressOf(from, query("games"), page, genres))).toBe(
      '/reference/genres?q={"where":[],"endpoint":"games"}',
    );
  });

  test("names its own table when it asks for it, and a q that names none is about it", () => {
    const own = query("genres");
    const href = addressOf(at("/reference/genres#Adventure"), own, page, genres);
    expect(path(href)).toBe('/reference/genres?q={"endpoint":"genres"}#Adventure');
    expect(asked(new URL(href), page, genres).s).toEqual(own);
    expect(asked(at('/reference/genres?q={"limit":3}'), page, genres).s).toEqual(
      query("genres", { limit: 3 }),
    );
    expect(askedFor(own, genres)).toEqual([]);
  });

  test("every address gives back the query it was written for", () => {
    const states = [
      genre(5),
      genre(31),
      genre(31, { select: ["name", "slug"], returns: "count" }),
      genre(31, { search: "zelda" }),
      query("games"),
      query("genres"),
      query("genres", { where: [{ id: 1, field: "name", op: "contains", values: ["a"] }] }),
    ];
    for (const from of [
      "/reference/genres",
      "/reference/genres#Adventure",
      '/reference/genres?q={"limit":3}',
    ])
      for (const s of states) {
        const back = asked(new URL(addressOf(at(from), s, page, genres)), page, genres).s;
        const plain = (x: QueryState) => ({ ...x, where: x.where.map(({ id: _id, ...c }) => c) });
        expect(plain(back)).toEqual(plain(s));
      }
  });
});

describe("askFor", () => {
  test("numbers the condition it adds apart from the others", () => {
    const s = genre(5, { where: [{ id: 1, field: "rating", op: "gte", values: ["80"] }] });
    expect(askFor(31, s, page, genres).where.map((c) => c.id)).toEqual([2, 1]);
  });

  test("changes the value and keeps the rest of the query", () => {
    const s = genre(5, {
      limit: 50,
      offset: 100,
      where: [
        { id: 7, field: "rating", op: "gte", values: ["80"] },
        { id: 9, field: "genres", op: "none", values: ["5", "31"] },
      ],
    });
    expect(askFor(31, s, page, genres)).toEqual({
      ...s,
      offset: 0,
      where: [
        { id: 7, field: "rating", op: "gte", values: ["80"] },
        { id: 9, field: "genres", op: "any", values: ["31"] },
      ],
    });
  });

  test("puts the condition back when it was taken out", () => {
    expect(askFor(31, query("games"), page, genres).where).toEqual([
      { id: 1, field: "genres", op: "any", values: ["31"] },
    ]);
  });

  test("goes to the table that has the value", () => {
    const image = (endpoint: string, id: number) =>
      query(endpoint, { where: [{ id: 1, field: "image_type", op: "eq", values: [String(id)] }] });
    const images: EnumUse = {
      values: [
        { key: "Artwork", id: 1, label: "Artwork" },
        { key: "MainCover", id: 8, label: "Main cover" },
      ],
      uses: [
        { endpoint: "artworks", field: "image_type", op: "eq" },
        { endpoint: "covers", field: "image_type", op: "eq", only: [8] },
      ],
    };
    const all: [QueryState, ...QueryState[]] = [
      image("artworks", 1),
      image("covers", 8),
      query("image_types"),
    ];
    expect(askFor(8, all[0], all, images)).toEqual(image("covers", 8));
    expect(askFor(1, image("covers", 8), all, images)).toEqual(image("artworks", 1));
    const main = at("/reference/image_types#MainCover");
    expect(asked(main, all, images).s).toEqual(image("covers", 8));
    expect(path(addressOf(at("/reference/image_types"), image("covers", 8), all, images))).toBe(
      "/reference/image_types#MainCover",
    );
  });
});
