// The page "Frameworks" says what was run: `bun scripts/frameworks.ts` makes
// its apps again, opens them, and writes their versions and the day.
import { expect, test } from "bun:test";
import ran from "../data/frameworks.json";
import { APPS, commonOf, markOfApp, written } from "../scripts/frameworks/apps.ts";
import { codeErrors } from "../scripts/guide-app.ts";
import { clientOn, kitScope, pretend, run } from "../scripts/hand-run.ts";
import { guideText } from "./guides";

const md = await guideText("frameworks");

test("each app ran as the page writes it", () => {
  // One that differs is to run again: `bun scripts/frameworks.ts` and its name.
  const marks = Object.entries(APPS).map(([name, app]) => [name, markOfApp(md, app)]);
  expect(Object.entries(ran).map(([name, { mark }]) => [name, mark])).toEqual(marks);
});

test("the page says the versions they ran on, and the day of the first", () => {
  expect(written(md, ran)).toBe(md);
});

test("the file for IGDB compiles with igdb-kit as it is here", () => {
  expect(codeErrors(new Map([["igdb.ts", commonOf(md)]]), { browser: false })).toEqual([]);
}, 60_000);

test("twenty cards send the requests that the page says", async () => {
  const { asked, fetch } = pretend();
  const igdb = clientOn(fetch, undefined, { grouped: true });
  const cards = "await Promise.all(Array.from({ length: 20 }, (_, i) => getGame(String(i))))";
  await run(`${commonOf(md).replace(/^export /gm, "")}\n${cards}`, kitScope(igdb));
  expect(md).toContain(
    `A page of twenty cards, each with its own \`getGame()\`, sends ${asked.length} requests to IGDB.`,
  );
});
