import { describe, expect, test } from "bun:test";
import {
  clean,
  titleKey,
  withoutEdition,
  withoutStoreLabels,
  withoutStorePrefix,
} from "../../src/core/titles";

const ofStore = (title: string) => withoutEdition(clean(title), { store: true });

describe("titles", () => {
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
      ["HITMAN 3 - Deluxe Edition", "HITMAN 3 - Deluxe Edition"],
      ["Big Mac", "Big Mac"],
      ["Multiplayer", "Multiplayer"],
    ] as const)
      expect(withoutStoreLabels(title)).toBe(game);
    for (const [title, game] of [
      ["EA SPORTS FIFA 23", "FIFA 23"],
      ["Tom Clancy’s Rainbow Six Siege", "Rainbow Six Siege"],
      ["Disney•Pixar Cars 2", "Pixar Cars 2"],
      ["[Chilla's Art] Parasocial", "Parasocial"],
      ["Disneyland Adventures", "Disneyland Adventures"],
      ["Disney", "Disney"],
    ] as const)
      expect(withoutStorePrefix(title)).toBe(game);
  });

  test("a word that JavaScript's objects hold is a word: constructor", () => {
    expect(titleKey("Bridge Constructor Portal II")).toBe("bridge constructor portal 2");
    expect(titleKey("toString valueOf __proto__")).toBe("tostring valueof proto");
  });

  test("a trademark sign alone between two words parts them", () => {
    expect(clean("Minecraft: PlayStation®4 Edition")).toBe("Minecraft: PlayStation 4 Edition");
    expect(clean("LEGO®Star Wars™: The Skywalker Saga")).toBe("LEGO Star Wars: The Skywalker Saga");
    expect(clean("DARK SOULS™ III")).toBe("DARK SOULS III");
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

  test("between IGDB's own games, a console in the name tells two games apart", () => {
    expect(withoutEdition("Minecraft: PlayStation 4 Edition")).toBe("Minecraft: PlayStation 4 Edition");
    expect(withoutEdition("Minecraft: Nintendo Switch 2 Edition")).toBe(
      "Minecraft: Nintendo Switch 2 Edition",
    );
    expect(withoutEdition("The Witcher 3: Wild Hunt - GOTY Edition (PS5)")).toBe("The Witcher 3: Wild Hunt");
  });
});
