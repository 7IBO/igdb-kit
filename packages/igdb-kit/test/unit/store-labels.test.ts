import { describe, expect, test } from "bun:test";
import { clean } from "../../src/core/titles";
import {
  withoutStoreEdition,
  withoutStoreLabels,
  withoutStorePrefix,
  withPlainBrands,
} from "../../src/query/store-labels";

const ofStore = (title: string) => withoutStoreEdition(clean(title));

describe("what a store adds to a title", () => {
  test("a brand is compared in one form", () => {
    expect(withPlainBrands("disneys hercules")).toBe("disney hercules");
    expect(withPlainBrands("tom clancys the division")).toBe("tom clancy the division");
    expect(withPlainBrands("sid meiers pirates")).toBe("sid meier pirates");
    expect(withPlainBrands("assassins creed")).toBe("assassins creed");
  });

  test("a store's title loses the edition that another language writes", () => {
    for (const [title, game] of [
      ["Forza Horizon 5 Édition Standard", "Forza Horizon 5"],
      ["FAR CRY 6 EDITION STANDARD", "FAR CRY 6"],
      ["The Witcher® 3: Wild Hunt – Édition Jeu de l’année", "The Witcher 3: Wild Hunt"],
      ["The Witcher 3: Wild Hunt - Edición Juego del Año", "The Witcher 3: Wild Hunt"],
      ["Cyberpunk 2077 - Edizione Ultimate", "Cyberpunk 2077"],
      ["Hogwarts Legacy: Edição Digital Deluxe", "Hogwarts Legacy"],
      ["Starfield Digitale Deluxe-Edition", "Starfield"],
    ] as const)
      expect(ofStore(title)).toBe(game);
    for (const title of ["Édition Standard", "L’Édition du siècle", "Clair Obscur: Expedition 33"])
      expect(ofStore(title)).toBe(title);
  });

  test("a store's title loses the console, the version and the edition it ends with", () => {
    for (const [title, game] of [
      ["Hogwarts Legacy PS5 Version", "Hogwarts Legacy"],
      ["ELDEN RING PS4 & PS5", "ELDEN RING"],
      ["NBA 2K24 for PS5™", "NBA 2K24"],
      ["Madden NFL 24 Xbox One & Xbox Series X|S", "Madden NFL 24"],
      ["Stray PlayStation®5", "Stray"],
      ["Grand Theft Auto V (PlayStation®5)", "Grand Theft Auto V"],
      ["Hitman World of Assassination - Xbox Series X|S Edition", "Hitman World of Assassination"],
      ["Kirby and the Forgotten Land – Nintendo Switch™ 2 Edition", "Kirby and the Forgotten Land"],
      ["OlliOlli PS4/PS3/PS Vita", "OlliOlli"],
      ["Call of Duty®: Modern Warfare® II - Cross-Gen Bundle", "Call of Duty: Modern Warfare II"],
      ["Tony Hawk's Pro Skater 1 + 2 - Cross-Gen Deluxe Bundle", "Tony Hawk's Pro Skater 1 + 2"],
      ["Persona 5 Royal PS4 & PS5 Digital Deluxe Edition", "Persona 5 Royal"],
      ["Hades - Windows Edition", "Hades"],
      ["Stray PS5 Bundle", "Stray"],
      ["Dead Cells for PS5 Version", "Dead Cells"],
      ["Hades PS4 & PC", "Hades"],
      ["Hades Windows & Xbox One", "Hades"],
      ["Hades PC", "Hades"],
      ["Celeste—PC", "Celeste"],
      ["Stray PS5 - Demo", "Stray"],
    ] as const) {
      expect(ofStore(title)).toBe(game);
    }
  });

  test("what a store adds for a machine or a sale is told from an edition", () => {
    for (const [title, game] of [
      ["Yakuza 0 for Windows 10", "Yakuza 0"],
      ["Dead Cells: Mac Edition", "Dead Cells"],
      ["Avowed - Digital Pre-Order Bundle", "Avowed"],
      ["HAWKED | Closed Alpha", "HAWKED"],
      ["Sifu (Demo)", "Sifu"],
      ["It Takes Two - Digital Version", "It Takes Two"],
      ["The Walking Dead: Season One", "The Walking Dead"],
      ["Gas Station Simulator - Airstrip DLC", "Gas Station Simulator - Airstrip"],
      ["Celeste - Mac", "Celeste"],
      ["Hades + Original Soundtrack", "Hades"],
      ["God of War (2005) (PS2)", "God of War (2005)"],
      ["Vector 2 Premium", "Vector 2"],
      ["Sonic Dash - Premium", "Sonic Dash"],
      ["Sifu - Trial", "Sifu"],
      ["Sifu Free Trial", "Sifu"],
      ["Hades II (Early Access)", "Hades II"],
      ["Grounded 2 - Game Preview", "Grounded 2"],
      ["Geometry Dash Full Version", "Geometry Dash"],
      ["Call of Duty: Black Ops III Beta", "Call of Duty: Black Ops III"],
      ["Halo 5 Beta Test", "Halo 5"],
      ["Surviving Mars: Green Planet Expansion", "Surviving Mars: Green Planet"],
      ["Age of Wonders 4: Expansion Pack", "Age of Wonders 4"],
      ["Batman - The Telltale Series - The Complete Season", "Batman - The Telltale Series"],
      ["Overwatch: Console Edition", "Overwatch"],
      ["Life is Strange: Free Edition", "Life is Strange"],
      ["Killer Instinct Legacy Edition", "Killer Instinct"],
      ["Stray Full Game", "Stray"],
      ["Stray Digital Download", "Stray"],
      ["Batman - Season 1", "Batman"],
      ["Hades [Pre-Order]", "Hades"],
      ["Halo Wars Pre-Order Bonus", "Halo Wars"],
      ["Halo Wars Pre-Order Exclusive", "Halo Wars"],
      ["Halo Wars Public Beta", "Halo Wars"],
      ["Halo Wars Expansion Pack", "Halo Wars"],
      ["Hades + Digital Soundtrack", "Hades"],
      ["Hades + Artbook", "Hades"],
      ["Hades + OST", "Hades"],
      ["Hades: Singleplayer", "Hades"],
      ["Hades - osx", "Hades"],
      // An edition is not one of these, and a name keeps the word it ends with.
      ...[
        "HITMAN 3 - Deluxe Edition",
        "Big Mac",
        "Multiplayer",
        "Street Fighter Alpha",
        "Time Trial",
        "Broken Windows",
        "Tech Demo",
        "Nioh Premium",
        "HorseHotel DLC",
      ].map((name) => [name, name] as const),
    ] as const)
      expect(withoutStoreLabels(title)).toBe(game);
    for (const [title, game] of [
      ["EA SPORTS FIFA 23", "FIFA 23"],
      ["Tom Clancy’s Rainbow Six Siege", "Rainbow Six Siege"],
      ["Disney•Pixar Cars 2", "Pixar Cars 2"],
      ["Disney's Hercules", "Hercules"],
      ["DreamWorks Shrek 2", "Shrek 2"],
      ["TC’s The Division", "The Division"],
      ["Sid Meier's Pirates!", "Pirates!"],
      ["[Chilla's Art] Parasocial", "Parasocial"],
      ["Disneyland Adventures", "Disneyland Adventures"],
      ["Disney", "Disney"],
    ] as const)
      expect(withoutStorePrefix(title)).toBe(game);
  });

  test("after a sign, a label goes whatever is left; without one, two words stay", () => {
    for (const label of [
      "PC",
      "Windows",
      "Beta",
      "Alpha",
      "Trial",
      "Demo",
      "Digital",
      "Premium",
      "DLC",
      "Expansion Pack",
      "Mac",
      "OS X",
      "Linux",
      "Steam",
      "Multiplayer",
      "Single Player",
    ])
      for (const title of [`Celeste - ${label}`, `Celeste: ${label}`, `Celeste (${label})`])
        expect([title, withoutStoreLabels(title)]).toEqual([title, "Celeste"]);
    for (const title of ["Prey | Beta", "Prey, Beta", "Prey -Beta", "Prey- Beta"])
      expect([title, withoutStoreLabels(title)]).toEqual([title, "Prey"]);
    expect(withoutStoreLabels("Prey-Beta")).toBe("Prey-Beta"); // a hyphen inside a word is no sign
    for (const label of ["Windows", "Beta", "Demo", "Premium", "DLC", "Expansion"]) {
      expect(withoutStoreLabels(`Dead Cells ${label}`)).toBe("Dead Cells");
      expect(withoutStoreLabels(`Celeste ${label}`)).toBe(`Celeste ${label}`);
    }
    for (const label of ["PC", "for Mac", "Steam Edition", "Mac Version", "PC/PS4", "PC & Xbox One"])
      expect(withoutStoreLabels(`Celeste ${label}`)).toBe("Celeste");
    expect(withoutStoreLabels("The Last NPC")).toBe("The Last NPC");
  });

  test("a name that only looks like one stays whole", () => {
    for (const title of [
      "Kill Switch",
      "1-2-Switch",
      "PlayStation 5",
      "Vita",
      "Rock Band 4",
      "Steam",
      "Cross-Gen",
    ]) {
      expect(ofStore(title)).toBe(title);
    }
  });
});
