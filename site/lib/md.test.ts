import { expect, test } from "bun:test";
import { addsOf } from "./adds";
import { ENUMS_INTRO } from "./enums";
import { guideOrder, guidePath, guideText } from "./guides";
import { functionTopic, guide, render } from "./md";
import { allEndpoints } from "./schema";
import { TOPICS } from "./topics";

const linked = (html: string) => [...html.matchAll(/<a[^>]*href="([^"]+)"/g)].map(([, href = ""]) => href);

test("a name leads to its page once in each part", async () => {
  const html = await render(
    "## One\n\n`releaseDate()` and `releaseDate(game, { locale })`, on `release_dates`.\n\n## Two\n\n`releaseDate()`",
  );
  expect(linked(html)).toEqual([
    "/functions/releases#releaseDate",
    "/reference/release_dates",
    "/functions/releases#releaseDate",
  ]);
});

test("the link of a call is on its name: its page has a value of its own", async () => {
  const link = (href: string, name: string) => `<a class="fn" href="/functions/${href}">${name}</a>`;
  expect(await render('`developedBy("Nintendo")`, then `igdb.batch()`')).toContain(
    `${link("conditions#developedBy", "developedBy")}("Nintendo")</code>, then <code class="nb">igdb.${link("client#batch", "batch()")}</code>`,
  );
  // A name that can break on a phone is still one.
  expect(await render('`multiplayerFields("multiplayer_modes")`')).toContain(
    `${link("play#multiplayerFields", "multiplayer<wbr>Fields")}(`,
  );
});

test("a filter and a function of one name each have their page", async () => {
  const html = await render('`g.supportsLanguage("fr", "audio")`, `supportsLanguage(game, "fr")`');
  expect(linked(html)).toEqual([
    "/functions/conditions#supportsLanguage",
    "/functions/languages#supportsLanguage",
  ]);
  expect(linked(await render("`mainGames()`, `g.mainGames()`"))).toEqual(["/functions/conditions#mainGames"]);
});

test("a call keeps what an option is by default beside its name, unless it is long", async () => {
  const whole = async (call: string) => {
    const html = await render(`<p class="call"><code>${call}</code></p>`);
    return [...html.matchAll(/<span class="nb">(.*?<\/span>)<\/span>/g)].map(([, one = ""]) =>
      one.replace(/<[^>]+>/g, ""),
    );
  };
  expect(await whole('imageUrl(id, size = "thumb", { retina = false, on? })')).toEqual([
    'size = "thumb"',
    "retina = false",
  ]);
  expect(await whole('sort(field, direction: "asc" | "desc" = "asc")')).toEqual(['= "asc"']);
  expect(await whole('of(kinds = "a value that no phone holds")')).toEqual([]);
});

test("a line of code, an option and a list of names keep no link", async () => {
  const said = [
    '`.where((g) => g.rating.gt(80))` then `.select("*").exclude("summary")`',
    "`regions` and `platforms` take one id or several",
    "`release_dates`, `game_videos`, `game_modes` and `age_ratings`",
  ];
  for (const text of said) expect(linked(await render(text))).toEqual([]);
  // Alone in its cell, a call that takes a function is a name, as the others of its column.
  const cells =
    "| Apicalypse | igdb-kit |\n|---|---|\n| `where rating > 80;` | `.where((g) => g.rating.gt(80))` |";
  expect(linked(await render(cells))).toEqual(["/functions/query#where"]);
  // The raw API's page is about the endpoints: there one word is one of them.
  expect(linked(await render("`platforms`", { endpoints: true }))).toEqual(["/reference/platforms"]);
  expect(linked(await render("`search` on `companies`", { endpoints: true }))).toEqual([
    "/reference/companies",
  ]);
});

test("a value of an enum opens on it, one that does not exist keeps no link", async () => {
  expect(linked(await render("`Platform.PlayStation5`, and not `Platform.PS5`"))).toEqual([
    "/reference/platforms#PlayStation5",
  ]);
  expect(linked(await render("`Platform`"))).toEqual(["/reference/platforms#enum"]);
});

test('under "Endpoint", one word is an endpoint', async () => {
  const html = await render("| Endpoint | Rows |\n|---|---|\n| `games` | 397,000, with `platforms` |");
  expect(linked(html)).toEqual(["/reference/games"]);
});

test("no page sends its reader to the part they are reading", async () => {
  const lost: string[] = [];
  const read = (at: string, html: string) => {
    // Nor to another value than the one it names.
    for (const [, name = ""] of html.matchAll(/<a class="fn" href="\/functions\/[^"]+">(.*?)<\/a>/g))
      if (/\((?!\))/.test(name)) lost.push(`${at}: ${name}`);
    for (const part of html.split(/(?=<h[23] )/)) {
      const here = `${at}#${/^<h[23] id="([^"]+)"/.exec(part)?.[1] ?? ""}`;
      const names = [...part.matchAll(/<a class="fn" href="([^"]+)"/g)].map(([, href = ""]) => href);
      for (const [i, href] of names.entries())
        if (href === here || names.indexOf(href) !== i) lost.push(`${here}: ${href}`);
    }
  };
  for (const g of guideOrder) read(guidePath(g), await guide(g));
  for (const t of TOPICS.flatMap((g) => g.topics)) read(`/functions/${t.slug}`, await functionTopic(t.slug));
  read("/reference/enums", await render(ENUMS_INTRO));
  for (const e of allEndpoints)
    for (const { code } of addsOf(e)) if (/\((?!\))/.test(code)) lost.push(`/reference/${e}: ${code}`);
  expect(lost).toEqual([]);
}, 20_000);

test("codes that write one need several ways stand under tabs, each without its first line", async () => {
  const html = await render(
    '```ts\n// With igdb-kit\nawait igdb.genres.select("name");\n```\n\n```js\n// With fetch\nawait fetch(url);\n```\n\nThen:\n\n```ts\nawait igdb.genres.count();\n```',
  );
  const blocks = html.split('<div class="panel codeblock"').slice(1);
  expect(blocks.map((b) => /data-ways="([^"]*)"/.exec(b)?.[1])).toEqual(["kit fetch", undefined]);
  expect([...html.matchAll(/data-code="([^"]*)"/g)].map(([, code]) => code)).toEqual([
    "await igdb.genres.select(&quot;name&quot;);",
    "await fetch(url);",
    "await igdb.genres.count();",
  ]);
  expect(html).not.toContain("// With");
});

test("a group of codes that the tabs would show empty or twice stops the build", async () => {
  const group = (...names: string[]) =>
    render(names.map((name) => `\`\`\`ts\n// With ${name}\nawait x;\n\`\`\``).join("\n\n"));
  expect(await group("igdb-kit", "igdb-api-node", "fetch")).toContain('data-ways="kit igdb-api-node fetch"');
  for (const wrong of [["igdb-kit"], ["fetch"], ["fetch", "igdb-kit"], ["igdb-kit", "fetch", "igdb-kit"]])
    expect(group(...wrong)).rejects.toThrow("Tabs open on igdb-kit");
  expect(group("igdb-kit", "axios")).rejects.toThrow("No tab is named axios");
});

test("figures under names stay a table on a phone, words do not", async () => {
  const table = (cell: string) =>
    render(`| | Requests | Covers |\n|---|---|---|\n| **fetch** | 20 | ${cell} |`);
  expect(await table("13 to 14")).toStartWith('<div class="tw fig"');
  // As a reader counts: the apostrophe is one character.
  expect(await table("IGDB's search")).toStartWith('<div class="tw fig"');
  expect(await table("Fourteen of the twenty")).toStartWith('<div class="tw"');
});

test("a line of a guide's code fits the page on a computer", async () => {
  const long: string[] = [];
  for (const slug of guideOrder)
    for (const [, block = ""] of (await guideText(slug)).matchAll(/```(?:tsx?|js)\n([\s\S]*?)```/g))
      for (const line of block.split("\n")) {
        // A comment goes beside the code, or under it.
        const code = line.replace(/\s*\/\/ .*$/, "");
        if (code.length > 88) long.push(`${slug}: ${code.trim()}`);
      }
  expect(long).toEqual([]);
});
