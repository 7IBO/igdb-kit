import { describe, expect, test } from "bun:test";
import { clean, titleKey, withoutEdition } from "../../src/core/titles";

describe("titles", () => {
  test("a word that JavaScript's objects hold is a word: constructor", () => {
    expect(titleKey("Bridge Constructor Portal II")).toBe("bridge constructor portal 2");
    expect(titleKey("toString valueOf __proto__")).toBe("tostring valueof proto");
  });

  test("a trademark sign alone between two words parts them", () => {
    expect(clean("Minecraft: PlayStation®4 Edition")).toBe("Minecraft: PlayStation 4 Edition");
    expect(clean("LEGO®Star Wars™: The Skywalker Saga")).toBe("LEGO Star Wars: The Skywalker Saga");
    expect(clean("DARK SOULS™ III")).toBe("DARK SOULS III");
  });

  test("between IGDB's own games, a console in the name tells two games apart", () => {
    expect(withoutEdition("Minecraft: PlayStation 4 Edition")).toBe("Minecraft: PlayStation 4 Edition");
    expect(withoutEdition("Minecraft: Nintendo Switch 2 Edition")).toBe(
      "Minecraft: Nintendo Switch 2 Edition",
    );
    expect(withoutEdition("The Witcher 3: Wild Hunt - GOTY Edition (PS5)")).toBe("The Witcher 3: Wild Hunt");
  });
});
