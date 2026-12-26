import { describe, expect, test } from "bun:test";
import { gamesNamed, localizedNamed, readingsOf, titlesNamed, worthOf } from "../../src/query/match-titles";

const worth = (title: string, name: string) => Math.round(worthOf(readingsOf(title), name) * 1000) / 1000;

describe("a store's title against IGDB's names", () => {
  test("the title is the name", () => {
    for (const [title, name] of [
      ["DARK SOULS™ III", "Dark Souls III"],
      ["Final Fantasy 7", "Final Fantasy VII"],
      ["FINAL FANTASY Ⅻ", "Final Fantasy XII"],
      ["Pokémon Épée", "Pokemon Epee"],
      ["BraveDungeon", "Brave Dungeon"],
      ["FarCry3", "Far Cry 3"],
      ["NieR:Automata", "NieR: Automata"],
      ["Witcher 3: Wild Hunt, The", "The Witcher 3: Wild Hunt"],
      ["Ratchet and Clank", "Ratchet & Clank"],
      ["METRO QUESTER | OSAKA", "Metro Quester: Osaka"],
      ["Minecraft: PlayStation®4 Edition", "Minecraft: PlayStation 4 Edition"],
      ["Bridge Constructor Portal", "Bridge Constructor Portal"],
      ["!!!", "!!!"],
      ["Disney Hercules", "Disney's Hercules"],
      ["Marvel's Avengers", "Marvel Avengers"],
      ["ドラゴンクエスト", "ﾄﾞﾗｺﾞﾝｸｴｽﾄ"], // half-width kana are the same letters
    ] as const)
      expect([title, name, worth(title, name)]).toEqual([title, name, 1]);
  });

  test("the title is the name but for what changes nothing", () => {
    for (const [title, name] of [
      ["Wolf Among Us", "The Wolf Among Us"],
      ["Police Quest 2 - Vengeance", "Police Quest II: The Vengeance"],
      ["Tomb Raider 1", "Tomb Raider"],
      ["D", "D: The Game"],
      ["Disciples 2 Gold", "Disciples II: Gold Edition"],
      ["It Takes Two - Digital Version", "It Takes Two"],
      ["Yakuza 0 for Windows 10", "Yakuza 0"],
      ["ELDEN RING PS4 & PS5", "Elden Ring"],
      ["ELDEN RING （ＰＳ５）", "Elden Ring"],
      ["HAWKED | Closed Alpha", "Hawked"],
      ["EA SPORTS FIFA 23", "FIFA 23"],
      ["Rainbow Six Siege", "Tom Clancy's Rainbow Six Siege"],
      ["Civilization VI", "Sid Meier's Civilization VI"],
      ["DreamWorks Shrek 2", "Shrek 2"],
      ["Vector 2 Premium", "Vector 2"],
      ["The Legend of Zelda: The Ocarina of Time", "The Legend of Zelda: Ocarina of Time"],
      ["Hades PC", "Hades"],
    ] as const)
      expect([title, name, worth(title, name)]).toEqual([title, name, 0.98]);
  });

  test("the title is one of two, or the name with an edition", () => {
    for (const [title, name] of [
      ["Resident Evil 5 / Biohazard 5", "Resident Evil 5"],
      ["The Closing Shift | 閉店事件", "The Closing Shift"],
      ["徹夜報告書 | Midnight Report", "Midnight Report"],
      ["WARRIORS OROCHI 4 - 無双OROCHI３", "無双OROCHI３"],
      ["DOOM (2016)", "Doom"],
      ["HITMAN 3 - Deluxe Edition", "Hitman 3"],
    ] as const)
      expect([title, name, worth(title, name)]).toEqual([title, name, 0.95]);
  });

  test("the title only looks like the name: under 0.9, the likelier first", () => {
    for (const [title, name, expected] of [
      // One says a part of the other.
      ["LISA", "Lisa: The Painful", 0.8],
      ["Disney Hercules", "Disney's Hercules: Action Game", 0.8],
      ["Episode 1 - Culture Shock", "Sam & Max: Save the World - Episode 1: Culture Shock", 0.8],
      ["TERA - Action MMORPG", "Tera", 0.75],
      ["The Walking Dead: Michonne - A Telltale Miniseries", "The Walking Dead: Michonne", 0.75],
      ["Dreamfall Chapters: Complete", "Dreamfall Chapters", 0.75],
      ["Crysis 3 - Single Player Campaign", "Crysis 3", 0.75],
      ["Deponia 3: Goodbye Deponia", "Goodbye Deponia", 0.6],
      ["Quake II: Ground Zero", "Quake II Mission Pack: Ground Zero", 0.648],
      ["Metro: Last Light", "Metro: Last Light - Ranger Mode", 0.8],
      ["Grim Dawn - Crucible", "Grim Dawn: Crucible Mode DLC", 0.73],
    ] as const)
      expect([title, name, worth(title, name)]).toEqual([title, name, expected]);
  });

  test("another game is under 0.5: a sequel, the game of a DLC, a name of the same words", () => {
    for (const [title, name] of [
      ["Divinity: Original Sin 2", "Divinity: Original Sin"],
      ["Resident Evil 5", "Resident Evil 6"],
      ["Quake II: Ground Zero", "Quake II"],
      ["Quake II: Ground Zero", "Map Pack for Quake II: Ground Zero"],
      ["LEGO Dimensions: Sonic Level Pack", "LEGO Dimensions: Portal 2 Level Pack"],
      ["TERA - Action MMORPG - Founder's Pack", "Tera"],
      ["Call of Duty: Modern Warfare - Season Pass", "Call of Duty: Modern Warfare"],
      ["Counter-Strike: GO", "Go"],
      ["Rayman Legends", "Legends"],
      ["Metro: Last Light", "Metro: Last Light Redux"],
      ["Final Fantasy II", "Final Fantasy Fables: Chocobo Tales 2"],
      ["Dying Light: Survival Pack", "Dying Light"],
      ["Two Point Hospital: Adventure Pack", "Two Point Hospital"],
      ...["Pass", "Bundle", "Set", "Kit", "Skin", "Guide", "Mode", "Upgrade", "Art Book"].map(
        (sold) => [`Dying Light: Survival ${sold}`, "Dying Light"] as const,
      ),
      ["Superhot", "Superhot VR"],
      ["Okami", "Okami HD"],
      ["Galaga Legions", "Galaga Legions DX"],
      ["Street Fighter", "Street Fighter EX"],
      ["The Division", "The Division Beta"],
      ["Splatoon 3", "Splatoon 3 Demo"],
      ["Crackdown", "Crackdown Alpha"],
      ["Elder Scrolls", "Elder Scrolls Online"],
      ["Black Desert", "Black Desert Mobile"],
      ["Everybody 1-2", "Everybody 1-2 Plus"],
    ] as const) {
      expect([title, name, worth(title, name) < 0.5]).toEqual([title, name, true]);
    }
  });

  test("a number alone is not left out before another: 1.5 is not 5", () => {
    expect(worth("Resident Evil 5", "Resident Evil 1.5")).toBeLessThan(0.9);
    expect(worth("Blaster Master Zero 2", "Blaster Master Zero 1 & 2")).toBeLessThan(0.9);
  });

  test("kana keep their voicing marks: パ, バ and ハ are three letters", () => {
    for (const [title, name] of [
      ["パズルボブル", "バズルボブル"],
      ["パズルボブル", "ハズルボブル"],
      ["ドラゴンクエスト", "トラコンクエスト"],
    ] as const)
      expect(worth(title, name)).toBeLessThan(0.9);
  });
});

describe("what match() asks", () => {
  test("the games named as the title, or as one of its starts or ends", () => {
    const filter = gamesNamed(readingsOf("It Takes Two - Digital Version"));
    expect(filter).toStartWith('slug = ("it-takes-two-digital-version",');
    for (const slug of ["it-takes-two", "digital-version"]) expect(filter).toContain(`"${slug}"`);
    expect(filter).toEndWith(' | name ~ "it%takes%two%digital%version" | name ~ "it%takes%two"');
    const heroes = "The Legend of Heroes: Trails of Cold Steel IV";
    expect(gamesNamed(readingsOf(`${heroes} - The End of Saga`))).toContain(
      '"the-legend-of-heroes-trails-of-cold-steel-iv"',
    );
  });

  test("the ways IGDB writes an address", () => {
    const filter = gamesNamed(readingsOf("Assassin's Creed & Co VII"));
    for (const slug of ["assassins-creed-and-co-vii", "assassin-s-creed-co-7", "assassins-creed-co-7"])
      expect(filter).toContain(`"${slug}"`);
  });

  test("numbers as digits and as numerals, and GOTY in full", () => {
    expect(titlesNamed(readingsOf("Dark Souls III"))).toBe('name ~ "dark%souls%iii" | name ~ "dark%souls%3"');
    expect(titlesNamed(readingsOf("Deus Ex GOTY Edition"))).toContain(
      'name ~ "deus%ex%game%of%the%year%edition"',
    );
  });

  test("words written as one, apart", () => {
    expect(titlesNamed(readingsOf("BraveDungeon"))).toBe('name ~ "brave%dungeon"');
  });

  test("any accent in localized titles", () => {
    expect(localizedNamed(readingsOf("Pokemon Ecarlate"))).toBe('name ~ "p_k_m__%___r__t_"');
  });

  test("the title as typed when its words would match too much, or when it ends on a sign", () => {
    expect(titlesNamed(readingsOf("Go"))).toBe('name ~ "Go"');
    expect(titlesNamed(readingsOf("Overcooked!"))).toBe('name ~ "overcooked" | name ~ "Overcooked!"');
    expect(titlesNamed(readingsOf("???"))).toBe('name ~ "???"');
  });

  test("the start of a title of more than eight words", () => {
    const [title] = readingsOf("Is It Wrong to Try to Pick Up Girls in a Dungeon Infinite Combate");
    expect(titlesNamed([title as NonNullable<typeof title>])).toBe('name ~ "is%it%wrong%to%try%to%pick%up%"');
    expect(gamesNamed(readingsOf(`${"word ".repeat(400)}end`)).length).toBeLessThan(8000);
  });

  test("addresses for a few thousand letters at most, those of the title first", () => {
    const words = Array.from({ length: 12 }, (_, i) => `extraordinarily${i}`);
    const filter = gamesNamed(readingsOf(`${words.join(" & ")} O'Neil`));
    const slugs = [...(/slug = \(([^)]*)\)/.exec(filter)?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((s) => s[1]);
    // Every way to write the whole title comes before its pieces.
    expect(slugs.slice(0, 5)).toEqual([
      `${words.join("-and-")}-oneil`,
      `${words.join("-")}-oneil`,
      `${words.join("-and-")}-o-neil`,
      `${words.join("-")}-o-neil`,
      `${words.join("-and-").replace(/(\d+)/g, "-$1")}-oneil`,
    ]);
    expect(slugs.join("").length).toBeWithin(3000, 4001);
  });

  test("a title longer than any name is cut", () => {
    expect(readingsOf("a : ".repeat(2000))[0]?.title).toHaveLength(300);
  });

  test("nothing for a title without a letter, a digit or a sign", () => {
    expect(readingsOf(" ™ ")).toEqual([]);
  });
});
