import { describe, expect, test } from "bun:test";
import { changes, didYouMean, distanceFrom, forgiven, unknownField } from "../../src/core/closest";
import { entities } from "../../src/generated/schema";
import { whateverAccents } from "../../src/query/search-words";

describe("typing mistakes", () => {
  test("one is a letter added, left out, replaced or swapped with the next", () => {
    for (const [typed, name] of [
      ["metroidd", "metroid"],
      ["metrod", "metroid"],
      ["metrold", "metroid"],
      ["metriod", "metroid"],
      ["naem", "name"],
    ] as const)
      expect([typed, changes(typed, name, 4)]).toEqual([typed, 1]);
    expect(changes("metroid", "metroid", 4)).toBe(0);
    expect(changes("abcdef", "badcfe", 4)).toBe(3);
    expect(changes("kitten", "sitting", 4)).toBe(3);
    // A letter of two units counts once.
    expect(changes("😀b", "😀", 1)).toBe(1);
  });

  test("are not counted above the most forgiven, nor on a text longer than any name", () => {
    expect(changes("kitten", "sitting", 2)).toBe(Number.POSITIVE_INFINITY);
    expect(changes("a", "abcdef", 4)).toBe(Number.POSITIVE_INFINITY);
    const long = "a".repeat(101);
    expect(changes(long, long, 4)).toBe(Number.POSITIVE_INFINITY);
    expect(changes(long.slice(1), long.slice(1), 4)).toBe(0);
  });

  test("one in four letters is forgiven, one in a short word, four at most", () => {
    expect(["", "x", "xy", "zelda", "metroidd", "nintendo switch", "a".repeat(80)].map(forgiven)).toEqual([
      0, 0, 1, 1, 2, 3, 4,
    ]);
  });
});

describe("how far a name is from what was typed", () => {
  const distance = (typed: string, name: string) => distanceFrom(typed)(name);

  test("held as words, then starting one, then mistakes, then inside a word", () => {
    expect(distance("ubisoft", "ubisoft montreal")).toBe(0);
    expect(distance("game boy", "gameboy")).toBe(0);
    expect(distance("assassins creed", "assassin's creed")).toBe(0);
    expect(distance("bandi", "digital bandidos")).toBe(0.25);
    expect(distance("nintedo", "nintendo")).toBe(1);
    expect(distance("sga", "sega")).toBe(1);
    expect(distance("sga", "xsgames")).toBe(1.25);
    // Inside a word, and one letter away as a whole.
    expect(distance("ega", "sega")).toBe(1);
    expect(distance("bethseda", "bethesda softworks")).toBe(1.5);
    expect(distance("rockstr north", "rockstar north limited")).toBe(1.5);
    expect(distance("nintendo co., ltd.", "nintendo")).toBe(5);
  });

  test("nothing to do with each other", () => {
    expect(distance("nobody games", "nintendo")).toBe(Number.POSITIVE_INFINITY);
    // "id" stands in "id software": two letters say nothing.
    expect(distance("id software", "id")).toBe(Number.POSITIVE_INFINITY);
    expect(distance("...", "nintendo")).toBe(Number.POSITIVE_INFINITY);
    // Signs alone hold no letter to compare.
    expect(distance("...", "?!")).toBe(Number.POSITIVE_INFINITY);
    // Longer than any name: not even its own.
    const long = "a".repeat(101);
    expect(distance(long, long)).toBe(Number.POSITIVE_INFINITY);
    expect(distance(long.slice(1), long.slice(1))).toBe(0);
  });
});

describe("the field meant", () => {
  const said = (path: string, entity = "Game") =>
    unknownField(entity, path, Object.keys(entities[entity] ?? {}));
  const meant = (path: string, entity?: string) => /Did you mean "(.*)"\?$/.exec(said(path, entity))?.[1];

  test("is a typing mistake, other capitals or a part of a name away", () => {
    expect(meant("naem")).toBe("name");
    expect(meant("platform")).toBe("platforms");
    expect(meant("firstReleaseDate")).toBe("first_release_date");
    expect(meant("release")).toBe("release_dates");
    expect(meant("languages")).toBe("language_supports");
    expect(meant("mode")).toBe("game_modes");
    expect(meant("GENRES")).toBe("genres");
    expect(meant("releaseDate")).toBe("release_dates");
    expect(meant("releaseType")).toBeUndefined();
    // A word of its own there, and three letters of "updated" elsewhere.
    expect(meant("date")).toBe("first_release_date");
    expect(meant("date", "Genre")).toBeUndefined();
    expect(meant("gmaes", "Company")).toBeUndefined();
    expect(meant("hltb")).toBeUndefined();
  });

  test("is what IGDB calls a field that other APIs have", () => {
    expect(meant("title")).toBe("name");
    expect(meant("Title", "Platform")).toBe("name");
    expect(meant("description")).toBe("summary");
    // Neither of these has a name.
    expect(meant("title", "ReleaseDate")).toBeUndefined();
    expect(meant("description", "Cover")).toBeUndefined();
  });

  test("keeps the first letter of a short word: a name is not a game", () => {
    expect(meant("name", "ReleaseDate")).toBeUndefined();
    expect(meant("gane", "ReleaseDate")).toBe("game");
    expect(meant("agmes", "Company")).toBeUndefined();
    expect(meant("amke", "ReleaseDate")).toBeUndefined();
    // One letter more, and the first one can be the mistake.
    expect(meant("rames", "Franchise")).toBe("games");
  });

  test("is the first of two as near", () => {
    expect(unknownField("Game", "nace", ["nave", "name"])).toEndWith('Did you mean "nave"?');
  });

  test("is said with the path to write", () => {
    expect(said("naem")).toBe('Unknown field "naem" on Game. Did you mean "name"?');
    expect(said("price")).toBe('Unknown field "price" on Game');
    expect(said("cover.imageId", "Cover")).toBe(
      'Unknown field "cover.imageId": Cover has no field "imageId". Did you mean "cover.image_id"?',
    );
  });

  test("is not guessed", () => {
    for (const field of ["", "__", "toString", "constructor", "price", "xy", "re", "ode"])
      expect([field, meant(field)]).toEqual([field, undefined]);
    // A release date has fields of one letter: "y", "m", "d".
    for (const field of ["", "-", "x"])
      expect([field, meant(field, "ReleaseDate")]).toEqual([field, undefined]);
  });
});

describe("a whole name whatever its accents", () => {
  test("each letter that can have one is any character", () => {
    expect(whateverAccents("Pokémon")).toBe("p_k_m__");
    expect(whateverAccents("Pokemon")).toBe("p_k_m__");
    expect(whateverAccents("Eidos Montreal")).toBe("__d__ m__tr___");
    expect(whateverAccents("任天堂")).toBe("任天堂");
    // Full-width letters, and an accent typed apart from its letter.
    expect(whateverAccents("ＢＭＷ é")).toBe("bmw _");
    expect(whateverAccents("e\u0301t")).toBe("_t");
  });

  test("the vowels alone when less than a letter in four would be left", () => {
    expect(whateverAccents("Sony")).toBe("s_n_");
    expect(whateverAccents("Déjà Vu")).toBe("d_j_ v_");
    expect(whateverAccents("Zoe")).toBe("z__");
    // Two letters of eight are enough, one of five is not.
    expect(whateverAccents("Nintendo")).toBe("___t__d_");
    expect(whateverAccents("Aioli")).toBeUndefined();
    expect(whateverAccents("EA")).toBeUndefined();
  });
});

test("didYouMean() ends a sentence with the names to suggest", () => {
  expect(didYouMean([])).toBe("");
  expect(didYouMean(["Nintendo"])).toBe('. Did you mean "Nintendo"?');
  expect(didYouMean(["A", "B"])).toBe('. Did you mean "A" or "B"?');
  expect(didYouMean(["A", "B", "C"])).toBe('. Did you mean "A", "B" or "C"?');
});
