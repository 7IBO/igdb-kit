// The search asked with the words a developer types, over the real pages: a
// name comes before the texts that say it, and a phrase or a typo still finds.
import { expect, test } from "bun:test";
import { find, type Item } from "./search";
import { entries, pages } from "./search-index";

const pool: Item[] = [...(await pages()), ...(await entries())];
const names = (text: string) => find(pool, text).map((i) => i.title);

test("the name typed comes first", () => {
  for (const [text, first] of [
    ["and", "and()"],
    [".where(", "where()"],
    ["games", "Games"],
    ["release dates", "Release dates"],
    ["PlatformFamily", "PlatformFamily"],
    ["null", "isNull()"],
    ["changelog", "Changelog"],
    ["openapi", "openapi.json"],
  ])
    expect([text, names(text)[0]]).toEqual([text, first]);
});

test("words in any order, a phrase the docs say otherwise, a typo", () => {
  for (const [text, held] of [
    ["ps5", "Platform.PlayStation5"],
    ["ps5 games", "Platform.PlayStation5"],
    ["genre names", "genres.name"],
    ["platforms by family", "Platform families"],
    ["list of genres", "Genres"],
    ["not found", "NotFoundError"],
    ["429", "RateLimitError"],
    ["image size", "imageUrl()"],
    ["upcoming games", "releases()"],
    ["trending", "popular()"],
    ["how long to beat", "timeToBeat()"],
    ["next page", "offset()"],
    ["breaking changes", "Changelog"],
    ["install", "Getting started"],
    ["relese", "releaseDate()"],
    ["franchsie", "Franchises"],
    ["platfrom", "Platforms"],
  ])
    expect([text, names(text).includes(held)]).toEqual([text, true]);
});

test("nothing is made up for what IGDB does not hold", () => {
  for (const text of ["achievements", "price"]) expect([text, names(text)]).toEqual([text, []]);
});

test("every word a phrase stands for finds something", async () => {
  const source = await Bun.file(new URL("./search.ts", import.meta.url)).text();
  const said = source.slice(source.indexOf("const SAID"), source.indexOf("const PER"));
  for (const [, word] of said.matchAll(/"?([\w ]+)"?: (?:\[|PAGES)/g))
    expect([word, names(word).length > 0]).toEqual([word, true]);
});

test("each result leads somewhere once", () => {
  const seen = pool.filter((i) => i.kind !== "Text").map((i) => `${i.kind} ${i.title} ${i.href}`);
  expect(seen.length - new Set(seen).size).toBe(0);
});
