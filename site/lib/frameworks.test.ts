// The page "Frameworks" says what was run: `bun scripts/frameworks.ts` makes
// its apps again, opens them, and writes their versions and the day.
import { expect, test } from "bun:test";
import ran from "../data/frameworks.json";
import { APPS, commonOf, filesOf, markOfApp, textOf, written } from "../scripts/frameworks/apps.ts";
import { codeErrors } from "../scripts/guide-app.ts";
import { clientOn, kitScope, pretend, run } from "../scripts/hand-run.ts";
import { guideText } from "./guides";

const md = await guideText("frameworks");
/** Each app by its name, with the guide that holds its files. */
const apps = await Promise.all(
  Object.entries(APPS).map(async ([name, app]) => ({ name, app, text: await textOf(app) })),
);
/** The file for IGDB of each app, by its path. */
const kits = Object.fromEntries(
  apps.map(({ name, app, text }) => [`${name}/${app.kit}`, filesOf(text, app)[app.kit] ?? ""]),
);
/** Where a framework keeps the key: it is not installed here. */
const KEPT = `declare module "cloudflare:workers" {
  export const env: { TWITCH_CLIENT_ID: string; TWITCH_CLIENT_SECRET: string };
}
declare module "$app/env/private" {
  export const TWITCH_CLIENT_ID: string, TWITCH_CLIENT_SECRET: string;
}
declare module "astro:env/server" {
  export const TWITCH_CLIENT_ID: string, TWITCH_CLIENT_SECRET: string;
}`;

test("each app ran as the page writes it", () => {
  // One that differs is to run again: `bun scripts/frameworks.ts` and its name.
  const marks = apps.map(({ name, app, text }) => [name, markOfApp(text, app)]);
  expect(Object.entries(ran).map(([name, { mark }]) => [name, mark])).toEqual(marks);
});

test("the page says the versions they ran on, and the day of the first", () => {
  expect(written(md, ran)).toBe(md);
});

test("each file for IGDB compiles with igdb-kit as it is here", () => {
  const files = new Map([["kept.d.ts", KEPT], ...Object.entries(kits)]);
  expect(codeErrors(files, { browser: false })).toEqual([]);
}, 60_000);

test("twenty cards send the requests that the page says", async () => {
  const cards = (asks: string) =>
    `await Promise.all(Array.from({ length: 20 }, (_, i) => getGame(${asks}String(i))))`;
  // A Worker opens a client for each request, and the page gives it to its cards.
  for (const code of [
    `${commonOf(md).kit}\n${cards("")}`,
    `${kits["workers/src/igdb.ts"]}\nconst igdb = openIGDB();\n${cards("igdb, ")}`,
  ]) {
    const { asked, fetch } = pretend();
    const createIGDB = () => clientOn(fetch, undefined, { grouped: true });
    await run(code.replace(/^export /gm, ""), { ...kitScope(createIGDB()), createIGDB, env: {} });
    expect(md).toContain(
      `A page of twenty cards, each with its own \`getGame()\`, sends ${asked.length} requests to IGDB.`,
    );
  }
});
