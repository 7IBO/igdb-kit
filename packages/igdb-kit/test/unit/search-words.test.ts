import { describe, expect, test } from "bun:test";
import {
  answersTo,
  anyAccentInOrder,
  beforeAnd,
  holdsInOrder,
  holdsInOrderAnyAccent,
  holdsWords,
  inOrder,
  isWord,
  typedWords,
  wordsOf,
} from "../../src/query/search-words";

/** What a name is worth for a text being typed, or for a whole one. */
function worthFor(text: string, whole = false) {
  const comparisons = answersTo(whole ? { words: wordsOf(text) } : typedWords(text), whole);
  return (name: string) => comparisons.map((answers) => answers(name)).find((worth) => worth !== undefined);
}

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

test('the last word of a text being typed, when it may be an "and"', () => {
  for (const [text, words, and] of [
    ["Tom and ", ["tom", "and"], "and"],
    ["black&", ["black", "and"], "and"],
    ["Tom ' &.", ["tom", "and"], "and"],
    ["hide and seek and", ["hide", "seek", "and"], "and"],
    ["tom a", ["tom", "a"], "a"],
    ["rise & fall an", ["rise", "fall", "an"], "an"],
    // After an "and", the next word.
    ["mario and a", ["mario", "a"]],
    ["mario & an", ["mario", "an"]],
    ["tom and and", ["tom"]],
    ["tom andr", ["tom", "andr"]],
    ["tom and jerry", ["tom", "jerry"]],
    ["live a live a", ["live", "a", "live", "a"]],
    ["r&d", ["r", "d"]],
    ["and", ["and"]],
    ["an", ["an"]],
    ["&", []],
    ["", []],
  ] as const)
    expect([text, typedWords(text)]).toEqual([text, and ? { words, and } : { words }] as never);
  expect([beforeAnd(["tom", "and"]), beforeAnd(["and"])]).toEqual([["tom"], ["and"]]);
});

describe("what IGDB is asked for", () => {
  test("names that hold each word, one way or another", () => {
    const filter = (text: string) => {
      const { words, and } = typedWords(text);
      return holdsWords(words, and);
    };
    const patterns = (text: string) =>
      [...filter(text).matchAll(/name ~ (\*?".*?"\*?)/g)].map((pattern) => pattern[1]);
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
      ["black an", ['*"black"*', '*"bla_k"*', '*"an"*', '*"&"*']],
      // "island" and "command" hold an "and".
      ["black and", ['*"black"*', '*"bla_k"*', '"and"*', '*" and"*', '*"-and"*', '*"&"*']],
      ["tom a", ['"tom"*', '*" tom"*', '*"-tom"*', '"a"*', '*" a"*', '*"-a"*', '*"&"*']],
      ["black and a", ['*"black"*', '*"bla_k"*', '*"a"*']],
      ["an black", ['*"an"*', '*"black"*', '*"bla_k"*']],
      ["an", ['"an"*', '*" an"*', '*"-an"*']], // for "&" alone, IGDB reads its whole table
      ["an elf an", ['"an"*', '*" an"*', '*"-an"*', '"elf"*', '*" elf"*', '*"-elf"*']],
      ["live a live", ['*"live"*', '*"liv_"*', '*"a"*']],
    ] as const)
      expect([text, patterns(text)]).toEqual([text, [...expected]]);
    // One past the words that are sent.
    expect(patterns("one two six ten red sun sky sea an")).not.toContain('*"&"*');
  });

  test("titles that hold the words in order, one typed twice once", () => {
    const words = wordsOf("the evil within the house");
    expect(holdsInOrder(words)).toBe('name ~ *"the%evil%within%house"*');
    expect(holdsInOrderAnyAccent(words)).toBe('name ~ *"th_%_v__%w_th__%h____"*');
    expect(holdsInOrder(["black", "an"], "an")).toBe('(name ~ *"black%an"* | name ~ *"black%&"*)');
    expect(holdsInOrderAnyAccent(["black", "an"], "an")).toBe('(name ~ *"bl_ck%_n"* | name ~ *"bl_ck%&"*)');
    expect(holdsInOrder(["black"], "and")).toBe('name ~ *"black"*');
    expect(holdsInOrder([..."abcdefgh", "an"], "an")).toBe('name ~ *"a%b%c%d%e%f%g%h%"*');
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
      ["ghosts n g", ["Ghosts 'n Goblins", "Super Ghosts 'n Goblins"]],
      // An "and" being typed, as names write it.
      ["tom a", ["Tom A", "Tom & Jerry", "Baby Tom ’n’ Jerry", "Tom 2: Attack"]],
      ["tom an", ["Tom & Jerry & Friends", "Baby Tom and Jerry"]],
      ["disney beauty an", ["Disney's Beauty and the Beast"]],
      ["witcher 3 an", ["Witcher III & Friends", "The Witcher 3 and Friends"]],
      [
        "tom and",
        [
          "Tom &",
          "Tom ’n’ Jerry",
          "Baby Tom & Jerry",
          "Tom Andrews",
          "Tom",
          "Tom Clancy’s The Division",
          "Jerry and Tom",
          "Tomb Raider",
        ],
      ],
      ["rock and", ["Rock'n'Roll Racing", "The Rock n' Rope", "Rock Band"]],
      ["ghosts and", ["Ghosts 'N Goblins", "Super Ghosts'n Goblins", "Ghosts Nest"]],
      ["hide and seek and", ["Hide and Seek & Run", "Run & Seek & Hide", "Hide and Seek"]],
      ["d&", ["D&D Lords of Waterdeep", "Robot R & D", "Dandelion"]],
      ["alex and", ["Alex & Friends", "Alex Kidd", "Alexander"]],
      ["and", ["And"]],
      ["hyper a", ["Hyperactive Ninja"]],
      // A space too many, or too few.
      ["fire boy an", ["Fireboy & Watergirl", "The Fireboy & Fire Boys"]],
      ["fire boy and", ["Fireboy & Watergirl", "Fire Boy", "Fireboy Watergirl Kiss"]],
      ["sa m and", ["Sam & Max", "Sam Max"]],
      ["spiderman a", ["Spider-Man and Venom"]],
      ["spiderman and", ["Spider-Man and Venom", "Spider-Man", "Spider-Man 2"]],
      ["abbaye des morts", ["L'Abbaye des Morts"]],
      // One typed already, and the next word.
      [
        "mario and sonic a",
        ["Mario & Sonic Adventure", "Super Mario and Sonic Advance", "Mario Attack & Sonic"],
      ],
      ["mario and a", ["Mario Attack", "Super Mario All-Stars", "Attack of Mario and Luigi"]],
      ["rush'n a", ["Rush'n Attack", "Super Rush'N Attack"]],
      ["rushn a", ["Rush'n Attack"]],
      ["rock n roll a", ["Rock 'n' Roll Adventures"]],
    ] as const) {
      const worth = worthFor(text);
      expect(names.filter((name) => worth(name) === undefined)).toEqual([]);
      // Two of the same worth would stay in the order they are given in, the wrong one.
      const sorted = [...names].reverse().sort((a, b) => Number(worth(b)) - Number(worth(a)));
      expect(sorted).toEqual([...names]);
    }
  });

  test("not a name that only has its letters", () => {
    for (const [text, name] of [
      ["i t", "It"],
      ["i t s", "Its Time"],
      ["chrono c", "Chrono Trigger"], // "c" is not the start of the "chrono" already found
      ["star stars", "Star Wars"],
      ["x men wolverine", "Wolverine of Men"],
      ["x wing x", "Xenon Wing"], // "x" is whole where it is not the last word
      ["hunt 2", "2077: The Hunt"],
      ["zelda", "Grizelda"],
      ["wicther", "The Witcher"],
      ["tom an", "Tom Clancy's The Division"],
      ["an", "Tom and Jerry"],
      // The "and" of another place of the name.
      ["tom an", "Jerry and Tom"],
      ["the an", "Ori and the Blind Forest"],
      ["yet an", "And Yet It Moves"],
      ["s a", "Gods & Kings"],
      ["s and", "Gods & Kings"],
      ["might and magic a", "Might & Magic III"],
      ["mario and an", "Mario & Luigi"],
      ["vitamin an", "Vitamin N"],
    ] as const)
      expect([text, name, worthFor(text)(name)]).toEqual([text, name, undefined]);
  });

  test("words apart count for less than any other answer, and the letter being typed for less still", () => {
    const worth = (text: string, name: string, whole?: boolean) => worthFor(text, whole)(name);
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
    expect(worth("tom an", "Tom & Jerry", true)).toBeUndefined();
    // A name without the "and" is worth what it was before it was typed, less 10.
    expect(worth("tom and", "Tomb Raider")).toBe(-9.5);
    expect(worth("s and", "Sand Land")).toBe(-9.5);
    expect(worth("d and", "Dandy & Randy")).toBe(-9.5);
    expect(worth("isl and", "Goofy and Max: Pirate Island")).toBe(-10.5);
    expect(worth("s and", "Sid Meier's Civilization V: Gods & Kings")).toBe(-9);
    expect(worth("tom a", "Tomahawk")).toBe(0.5); // not known yet to be an "and"
  });
});
