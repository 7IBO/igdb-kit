import { describe, expect, test } from "bun:test";
import {
  anyAccentInOrder,
  holdsWords,
  inOrder,
  isWord,
  matcher,
  wordsOf,
} from "../../src/query/search-words";

test("the words of a typed text", () => {
  for (const [text, words] of [
    ["  The Witcher: Wild-Hunt! ", ["the", "witcher", "wild", "hunt"]],
    ["Ratchet & Clank and more", ["ratchet", "clank", "more"]],
    ["and", ["and"]], // nothing else to look for
    ["S.T.A.L.K.E.R. 2", ["s't'a'l'k'e'r", "2"]],
    ["'Assassin’s'", ["assassin’s"]],
    ["ＦＩＦＡ ２３", ["fifa", "23"]],
  ] as const)
    expect([text, wordsOf(text)]).toEqual([text, [...words]]);
  expect(wordsOf("super ".repeat(20_000))).toHaveLength(50);
});

describe("what IGDB is asked for", () => {
  test("names that hold each word, one way or another", () => {
    const patterns = (text: string) =>
      [...holdsWords(wordsOf(text)).matchAll(/name ~ (\*?".*?"\*?)/g)].map((pattern) => pattern[1]);
    for (const [text, expected] of [
      // Alone, a short word starts a name or one of its words: it stands inside too many others.
      ["fez", ['"fez"*', '*" fez"*', '*"-fez"*']],
      ["re4", ['"re4"*', '*" re4"*', '*"-re4"*']], // "re%4" would find any name with both
      ["it takes", ['*"it"*', '*"takes"*', '*"t_kes"*', '*"tak_s"*', '*"take_s"*']],
      ["剣", ['*"剣"*']], // Japanese has no spaces
      ["f.e.a.r.", ['*"fear"*', '*"f_e_a_r"*']],
      ["dark 3", ['*"dark"*', '*"3"*', '*"iii"*']],
      ["dark3", ['*"dark3"*', '*"d_rk3"*', '*"dark%3"*', '*"dark%iii"*']],
    ] as const)
      expect([text, patterns(text)]).toEqual([text, [...expected]]);
  });

  test("names in the order of the words", () => {
    expect(inOrder(["f'e'a'r"])).toBe("f_e_a_r");
    expect(inOrder(["assassin's", "creed", "iii"])).toBe("assassin%s%creed%iii");
    expect(inOrder(["far", "cry3"])).toBe("far%cry%3");
  });

  test("any accent, as long as letters are left to look up", () => {
    expect(anyAccentInOrder(["pokemon", "ecarlate"])).toBe("p_k_m__%___r__t_");
    expect(anyAccentInOrder(["ecarlate"])).toBe("_c_rl_t_");
    expect(anyAccentInOrder(["assassins"])).toBe("_ss_ss_ns");
    expect(anyAccentInOrder(["aeon"])).toBe("aeon");
    expect(anyAccentInOrder(["ウィッチャー3"])).toBe("ウィッチャー_"); // IGDB may have "３"
  });

  test("few letters of a long word", () => {
    expect(isWord("doom")).toBe('(name ~ "doom")');
    expect(isWord("a".repeat(300)).length).toBeLessThan(1000);
  });
});

describe("the names that answer a typed text", () => {
  test("the best first", () => {
    for (const [text, names] of [
      ["doom", ["Doom", "Doom Eternal", "Classic Doom", "Doomsday", "The Doomed"]],
      ["cs go", ["CS:GO", "CSGO", "CSGO: Classic Offensive"]],
      [
        "assassins creed",
        ["Assassin's Creed", "AssassinsCreed", "Assassin's Creed II", "Tales of Assassin's Creed"],
      ],
      [
        "s.t.a.l.k.e.r. 2",
        ["S.T.A.L.K.E.R. 2", "S.T.A.L.K.E.R. 2: Heart of Chornobyl", "Call of S.T.A.L.K.E.R. 2"],
      ],
      ["p.t.", ["P.T.", "PT Boats"]],
      ["クエスト", ["クエスト", "クエスト 2", "ドラゴンクエスト"]], // no space before a word
      ["witcher iii wild", ["Witcher 3 Wild", "The Witcher 3: Wild Hunt", "Wild Hunt: The Witcher 3"]],
    ] as const) {
      const worth = matcher(wordsOf(text));
      expect(names.filter((name) => worth(name) === undefined)).toEqual([]);
      // Two of the same worth would stay in the order they are given in, the wrong one.
      const sorted = [...names].reverse().sort((a, b) => Number(worth(b)) - Number(worth(a)));
      expect(sorted).toEqual([...names]);
    }
  });

  test("not a name that only has its letters", () => {
    for (const [text, name] of [
      ["i t", "It"],
      ["vitamin c", "Crazy Vitamins"],
      ["hunt 2", "2077: The Hunt"],
      ["zelda", "Grizelda"],
      ["wicther", "The Witcher"],
    ] as const)
      expect([text, name, matcher(wordsOf(text))(name)]).toEqual([text, name, undefined]);
  });
});
