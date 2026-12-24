import { expect, test } from "bun:test";
import { guideOrder, guidePath, guideText } from "./guides";
import { functionTopic, guide, render } from "./md";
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
    for (const part of html.split(/(?=<h[23] )/)) {
      const here = `${at}#${/^<h[23] id="([^"]+)"/.exec(part)?.[1] ?? ""}`;
      const names = [...part.matchAll(/<a class="fn" href="([^"]+)"/g)].map(([, href = ""]) => href);
      for (const [i, href] of names.entries())
        if (href === here || names.indexOf(href) !== i) lost.push(`${here}: ${href}`);
    }
  };
  for (const g of guideOrder) read(guidePath(g), await guide(g));
  for (const t of TOPICS.flatMap((g) => g.topics)) read(`/functions/${t.slug}`, await functionTopic(t.slug));
  expect(lost).toEqual([]);
}, 20_000);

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
