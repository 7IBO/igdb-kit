import { describe, expect, test } from "bun:test";
import { changes, didYouMean, distance, forgiven, unknownField } from "../../src/core/closest";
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
  test("held as words, then inside a word, then mistakes, then the start of a longer name", () => {
    expect(distance("ubisoft", "ubisoft montreal")).toBe(0);
    expect(distance("game boy", "gameboy")).toBe(0);
    expect(distance("assassins creed", "assassin's creed")).toBe(0);
    expect(distance("ea", "team17")).toBe(0.25);
    expect(distance("nintedo", "nintendo")).toBe(1);
    expect(distance("bethseda", "bethesda softworks")).toBe(1.5);
    expect(distance("nintendo co., ltd.", "nintendo")).toBe(5);
  });

  test("nothing to do with each other", () => {
    expect(distance("nobody games", "nintendo")).toBe(Number.POSITIVE_INFINITY);
    // "id" stands in "id software": two letters say nothing.
    expect(distance("id software", "id")).toBe(Number.POSITIVE_INFINITY);
    expect(distance("...", "nintendo")).toBe(Number.POSITIVE_INFINITY);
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
    expect(meant("hltb")).toBeUndefined();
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
    expect(whateverAccents("Pokémon")).toEqual(["p_k_m_n"]);
    expect(whateverAccents("Pokemon")).toEqual(["p_k_m_n"]);
    expect(whateverAccents("Eidos Montreal")).toEqual(["__d__ m__tr___"]);
  });

  test("one letter at a time when too little would be left to look up", () => {
    expect(whateverAccents("Zoe")).toEqual(["z_e", "zo_"]);
    expect(whateverAccents("任天堂")).toEqual([]);
  });
});

test("didYouMean() ends a sentence with the names to suggest", () => {
  expect(didYouMean([])).toBe("");
  expect(didYouMean(["Nintendo"])).toBe('. Did you mean "Nintendo"?');
  expect(didYouMean(["A", "B"])).toBe('. Did you mean "A" or "B"?');
  expect(didYouMean(["A", "B", "C"])).toBe('. Did you mean "A", "B" or "C"?');
});
