import { describe, expect, test } from "bun:test";
import {
  anyAccentInOrder,
  holdsInOrder,
  holdsInOrderAnyAccent,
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
    ["DARK SOULS™ III", ["dark", "souls", "iii"]],
    ["LEGO®Star Wars™", ["lego", "star", "wars"]],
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
      ["dont", ['*"dont"*', '*"don_t"*']],
      ["its", ['"its"*', '*" its"*', '*"-its"*']],
      ["well", ['*"well"*']], // "we_ll" has no three letters in a row to look up
      ["well done", ['*"well"*', '*"we_ll"*', '*"done"*', '*"don_"*']],
      ["idle this", ['*"idle"*', '*"_dle"*', '*"idl_"*', '*"this"*', '*"thi_s"*']],
      ["is it", ['"is"*', '*" is"*', '*"-is"*', '"it"*', '*" it"*', '*"-it"*']],
      ["its time", ['*"its"*', '*"it_s"*', '*"time"*', '*"tim_"*']],
      ["im here", ['*"im"*', '*"i_m"*', '*"here"*', '*"her_"*']],
      ["youll", ['*"youll"*', '*"_oull"*', '*"y_ull"*', '*"you_ll"*']],
      ["the doom the", ['*"the"*', '*"doom"*']],
      ["dark3", ['*"dark3"*', '*"d_rk3"*', '*"dark%3"*', '*"dark%iii"*']],
    ] as const)
      expect([text, patterns(text)]).toEqual([text, [...expected]]);
  });

  test("titles that hold the words in order, one typed twice once", () => {
    const words = wordsOf("the evil within the house");
    expect(holdsInOrder(words)).toBe('name ~ *"the%evil%within%house"*');
    expect(holdsInOrderAnyAccent(words)).toBe('name ~ *"th_%_v__%w_th__%h____"*');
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
    // In lower case, "İ" is an "i" and a dot: one letter.
    expect(isWord(wordsOf("İstanbul")[0] as string)).toBe('(name ~ "_stanbul")');
    expect(anyAccentInOrder(wordsOf("İstanbul"))).toBe("_st_nb_l");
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
      ["souls™", ["SOULS™", "Souls Sworn", "Dark Souls III"]],
      // A letter alone is a word of its name, or one being typed when it is the last.
      ["resident evil veronica x", ["Resident Evil: Veronica X", "Resident Evil Code: Veronica X HD"]],
      ["x-men wolverine", ["X-Men: Wolverine", "X-Men: Wolverine's Rage", "Wolverine and the X-Men"]],
      ["a hat time", ["A Hat Time", "A Hat in Time"]],
      ["vitamin c", ["Vitamin C", "Multi Vitamin C", "Vitamin Connection", "Crazy Vitamins"]],
      ["witcher wild hu", ["Wild Hunt: The Witcher"]],
      ["the witcher 3 the wild hunt", ["The Witcher 3: The Wild Hunt", "The Witcher 3: Wild Hunt"]],
      ["its about time", ["It's About Time", "Plants vs. Zombies 2: It’s About Time"]],
      ["ゼルダ 伝説", ["ゼルダ 伝説", "ゼルダの伝説 神々のトライフォース"]],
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
      ["chrono c", "Chrono Trigger"], // "c" is not the start of the "chrono" already found
      ["star stars", "Star Wars"],
      ["x men wolverine", "Wolverine of Men"],
      ["x wing x", "Xenon Wing"], // "x" is whole where it is not the last word
      ["hunt 2", "2077: The Hunt"],
      ["zelda", "Grizelda"],
      ["wicther", "The Witcher"],
    ] as const)
      expect([text, name, matcher(wordsOf(text))(name)]).toEqual([text, name, undefined]);
  });

  test("words apart count for less than any other answer, and the letter being typed for less still", () => {
    const worth = (text: string, name: string, whole?: boolean) => matcher(wordsOf(text), whole)(name);
    expect(worth("ゼルダ", "リンクとゼルダの伝説")).toBe(1);
    expect(worth("wild witcher", "The Witcher 3: Wild Hunt")).toBe(-3);
    expect(worth("witcher wild h", "The Witcher 3: Wild Hunt")).toBe(-5);
    expect(worth("hunt witcher 3", "The Witcher 3: Wild Hunt")).toBe(-3); // a digit is a whole number
    expect(worth("wild h wild", "The Witcher 3: Wild Hunt")).toBeUndefined(); // "h" is not the last word
    // Each word takes one of the name, the longest first.
    expect(worth("star stars", "Stars of the Star")).toBe(-3);
    // A title that nobody is typing has no unfinished letter, whichever way its number is written.
    expect(worth("final fantasy 7 w", "Final Fantasy VII World")).toBe(0.5);
    expect(worth("final fantasy 7 w", "Final Fantasy VII World", true)).toBeUndefined();
  });
});
