// The search asked with the words a developer types, over the real pages: a
// name comes before the texts that say it, and a phrase or a typo still finds.
import { expect, test } from "bun:test";
import kit from "../../packages/igdb-kit/package.json";
import { find, type Item, SAID } from "./search";
import { entries, pages } from "./search-index";

const pool: Item[] = [...(await pages()), ...(await entries())];
const names = (text: string) => find(pool, text).list.map((i) => i.title);

test("two results of a kind are never one for the list that shows them", () => {
  // Its key: with the address alone, lt() stays above limit() from the letter before.
  const seen = new Map<string, number>();
  for (const i of pool) {
    const key = `${i.kind}: ${i.title} ${i.href}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  expect([...seen].filter(([, n]) => n > 1).map(([key]) => key)).toEqual([]);
});

test("the name typed comes first", () => {
  for (const [text, first] of [
    ["and", "and()"],
    [".where(", "where()"],
    ["games", "Games"],
    ["release dates", "Release dates"],
    ["PlatformFamily", "PlatformFamily"],
    ["company", "companies()"],
    ["null", "isNull()"],
    ["gte", "gte()"],
    ["not null", "notNull()"],
    ["changelog", "Changelog"],
    ["openapi", "openapi.json"],
    ["privacy", "Privacy"],
    ["gdpr", "Privacy"],
    ["personal data", "Privacy"],
    ["legal", "Legal notice"],
    ["imprint", "Legal notice"],
    ["privacy page", "Privacy"],
    ["hosting", "In production"],
  ])
    expect([text, names(text)[0]]).toEqual([text, first]);
  // Found by who looks for them, and not among the first pages to read.
  expect(names("")).not.toContain("Privacy");
});

test("words in any order, a phrase the docs say otherwise, a typo", () => {
  for (const [text, held] of [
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
    ["contact", "Legal notice"],
    ["contact igdb", "Terms"],
    ["cookies", "Privacy"],
    ["browser cookies", "From the browser"],
    ["redis hosting", "Several servers"],
    ["image hosting", "Images"],
    ["hosting on vercel", "Next.js"],
  ])
    expect([text, names(text).includes(held)]).toEqual([text, true]);
});

test("nothing is made up for what IGDB does not hold", () => {
  for (const text of ["achievements", "price"]) expect([text, names(text)]).toEqual([text, []]);
});

test("the title of a game asks IGDB for it, and finds no page by a piece of a word", () => {
  for (const [text, title] of [
    ["elden ring", "Filtering"],
    ["red dead redemption", "redisCache()"],
    ["the last of us", "AgeRatingOrganization.USK"],
    ["zelda", ""],
    ["hades", ""],
    // A word of theirs is a question about the docs, which has its answer first.
    ["astro bot", "Images"],
    ["total war", "Images"],
    ["mirror's edge", "Images"],
  ] as const) {
    const { list, game } = find(pool, text);
    expect([text, list.some((i) => i.title === title), game?.title]).toEqual([
      text,
      false,
      `Search the games for “${text}”`,
    ]);
    expect(JSON.parse(new URL(game?.href ?? "", "https://docs.test").searchParams.get("q") ?? "")).toEqual({
      search: text,
    });
  }
  // What the docs name is not a game to look for.
  for (const text of [
    "games",
    "ps5",
    "api key",
    "t_cover_big",
    "first_release_date",
    "igdb python example",
    "react.js",
    "react-router",
    "environment variables",
  ])
    expect([text, find(pool, text).game]).toEqual([text, undefined]);
});

test("a value leads to its line in the page of its table, and says its id", () => {
  const first = (text: string) => {
    const i = find(pool, text).list[0];
    return [text, i?.title, i?.href, i?.id];
  };
  for (const [text, title, href, id] of [
    ["adventure", "Genre.Adventure", "/reference/genres#Adventure", 31],
    ["ps5", "Platform.PlayStation5", "/reference/platforms#PlayStation5", 167],
    ["167", "Platform.PlayStation5", "/reference/platforms#PlayStation5", 167],
    ["windows", "Platform.PCMicrosoftWindows", "/reference/platforms#PCMicrosoftWindows", 6],
    ["games on switch 2", "Platform.NintendoSwitch2", "/reference/platforms#NintendoSwitch2", 508],
    // Two enums have a Europe: the one of the release dates is asked for more.
    ["europe", "ReleaseDateRegion.Europe", "/reference/release_date_regions#Europe", 1],
    ["genre ids", "Genre", "/reference/genres#enum", undefined],
  ] as const)
    expect(first(text)).toEqual([text, title, href, id]);
});

test("a field typed in full comes first", () => {
  for (const name of ["games.franchises", "games.cover", "covers.image_id", "platform.playstation5"])
    expect(names(name)[0]?.toLowerCase()).toBe(name);
});

test("the name a field had before leads to the one it has", () => {
  const [first] = find(pool, "games.category").list;
  expect([first?.title, first?.in, first?.href]).toEqual([
    "games.category",
    "now game_type",
    "/reference/games#field-game_type",
  ]);
  expect(names("category")[0]).toBe("games.category");
});

test("the questions of someone who arrives have their answer first", () => {
  for (const [text, first] of [
    ["get a key", "Get a key"],
    ["how do I get an API key", "Get a key"],
    ["create a twitch app", "Get a key"],
    ["php", "The raw API"],
    ["igdb python example", "The raw API"],
    ["apicalypse", "Apicalypse"],
    ["igdb query syntax", "Apicalypse"],
    ["apicalypse filter", "Filters"],
    ["multiquery", "Several queries at once"],
    ["Multi-Query", "Several queries at once"],
    ["apicalypse multi-query", "Several queries at once"],
    ["syntax error", "QueryError"],
    ["sort syntax", "sort()"],
    ["webhook syntax", "Webhooks"],
    ["postman", "Send a request"],
    ["commercial use", "Terms"],
    ["next.js", "Next.js"],
    ["react", "React with Vite"],
    ["react.js", "React with Vite"],
    ["vue", "Nuxt"],
    ["nuxt.js", "Nuxt"],
    ["svelte", "SvelteKit"],
    ["astro", "Astro"],
    ["remix", "React Router"],
    ["hono", "Hono"],
    ["express.js", "Express"],
    ["solid.js", "Frameworks"],
    // The name of a framework beside another word, and that of its package.
    ["react-router", "React Router"],
    ["react router loader", "React Router"],
    ["sveltekit env", "SvelteKit"],
    ["workers env", "Cloudflare Workers"],
    ["astro vercel", "Astro"],
    ["tanstack start", "Frameworks"],
    [".env", "The same file everywhere"],
    ["environment variables", "The same file everywhere"],
    ["websites", "Websites"],
    ["nestjs", "Frameworks"],
    ["cloudflare workers", "Cloudflare Workers"],
    ["laravel", "The raw API"],
    ["does it work with deno", "Getting started"],
    ["400", "QueryError"],
    ["403", "QueryError"],
    ["firewall", "QueryError"],
    ["rate limit", "What IGDB allows"],
    ["returns an empty array", "Limits and errors"],
    ["store all the games", "Local copy"],
    ["autocomplete", "A search box"],
    ["next releases", "Release calendar"],
    ["trailers", "videoLinks()"],
    ["the image is small", "imageUrl()"],
    ["description of a game", "games.summary"],
    ["webhook not received", "Webhooks"],
    ["search box", "A search box"],
    ["search as you type", "A search box"],
  ])
    expect([text, names(text)[0]]).toEqual([text, first]);
});

test("a part of igdb-kit seen in an import leads to the guide that tells of it", () => {
  const parts = Object.keys(kit.exports).filter((part) => /^\.\/(?!package)/.test(part));
  const led = parts.map((part) => [part.slice(2), find(pool, `igdb-kit${part.slice(1)}`).list[0]?.href]);
  const languages = "fr de es pt-BR pl ru ja zh-CN".split(" ");
  expect(Object.fromEntries(led)).toEqual({
    browser: "/guides/production#from-the-browser",
    redis: "/guides/production#several-servers",
    webhooks: "/guides/local-copy#webhooks",
    proxy: "/guides/production#from-the-browser",
    game: "/guides/display",
    schema: "/guides/local-copy#create-the-tables",
    mcp: "/guides/mcp#in-your-own-server",
    ...Object.fromEntries(["", ...languages].map((of) => [`i18n${of && `/${of}`}`, "/guides/languages"])),
  });
});

test("every answer written by hand is a title of the docs", () => {
  const titles = new Set(pool.filter((i) => i.kind !== "Text").map((i) => i.title));
  expect(SAID.flatMap(([, answers]) => answers).filter((a) => !titles.has(a))).toEqual([]);
  // A question asked twice would have the answer of the first line alone.
  const typed = SAID.flatMap(([asked]) => asked);
  expect(typed.filter((t, i) => typed.indexOf(t) !== i)).toEqual([]);
});

test("each result leads somewhere once", () => {
  const seen = pool.filter((i) => i.kind !== "Text").map((i) => `${i.kind} ${i.title} ${i.href}`);
  expect(seen.length - new Set(seen).size).toBe(0);
  // A section found by its title is not there again for its text.
  const opened = find(pool, "deleted games").list.map((i) => i.href);
  expect(opened).toContain("/guides/local-copy#what-was-deleted");
  expect(opened.filter((h, i) => opened.indexOf(h) !== i)).toEqual([]);
});
