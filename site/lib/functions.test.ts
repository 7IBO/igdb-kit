import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { exampleErrors, functions, notImported } from "../scripts/functions.ts";
import { functionsFile } from "../scripts/functions-file.ts";
import { appErrors, appFiles } from "../scripts/guide-app.ts";
import { type Entry, LEFT_OUT, summary, TOPICS, topicText } from "./functions";
import { DOCS, guides, guideText, packageFile, taught } from "./guides";

const all = functions();
const key = (e: Entry) => (e.of ? `${e.of}.${e.name}` : e.name);
const items = TOPICS.flatMap((g) => g.topics.flatMap((t) => t.items.flatMap((i) => i.split(" "))));
const covered = (e: Entry, by: string[]) =>
  by.includes(key(e)) || (e.of !== undefined && by.includes(`${e.of}.*`));

test("every function and method of igdb-kit is on one page of functions, or left out for a reason", () => {
  const left = Object.keys(LEFT_OUT);
  expect(all.filter((e) => !covered(e, items) && !covered(e, left)).map(key)).toEqual([]);
  expect(items.filter((i, at) => items.indexOf(i) !== at)).toEqual([]);
  // Nothing named that is gone.
  const known = new Set(all.flatMap((e) => [key(e), `${e.of}.*`]));
  expect([...items, ...left].filter((i) => !known.has(i))).toEqual([]);
});

test("functions.md, which ships with the package, is written from the comments of today", async () => {
  // After a change: bun scripts/prebuild.ts && bun scripts/functions-file.ts
  expect(await packageFile("functions.md")).toBe(await functionsFile());
});

test("a function's line in the list closes the code and the parentheses it opens", () => {
  const lines = all.filter((e) => covered(e, items) && e.doc).map(summary);
  const open = (t: string) =>
    t.split("`").length % 2 === 0 || t.split("(").length !== t.split(")").length || /[:,]\.$/.test(t);
  expect(lines.filter(open)).toEqual([]);
});

test("every function on a page says what it does", () => {
  const silent = all.filter((e) => covered(e, items) && !e.doc && !e.deprecated);
  expect(silent.map(key)).toEqual([]);
});

test("every option and every key a page lists says what it is", () => {
  const empty = all
    .filter((e) => covered(e, items) && !/Filter$/.test(e.of ?? ""))
    .flatMap((e) =>
      [...e.params.flatMap((p) => p.members ?? []), ...(e.givesName === "QueryOf" ? [] : (e.gives ?? []))]
        .filter((m) => !m.doc)
        .map((m) => `${key(e)} ${m.name}`),
    );
  expect(empty).toEqual([]);
});

test("an enum's value named in a comment is one igdb-kit has", async () => {
  const kit = (await import("../../packages/igdb-kit/src/index")) as unknown as Record<string, object>;
  const text = JSON.stringify(all);
  const named = [...text.matchAll(/`([A-Z]\w+)\.([A-Z]\w+)`/g)].filter(([, name = ""]) => kit[name]);
  expect(named.length).toBeGreaterThan(5);
  expect(named.filter(([, name = "", key = ""]) => !(key in (kit[name] ?? {}))).map(([t]) => t)).toEqual([]);
});

test("the examples in igdb-kit's comments compile", () => {
  expect(exampleErrors()).toEqual([]);
});

test("the examples of the guides and of the README compile", async () => {
  const guides = await Promise.all(
    readdirSync(DOCS)
      .filter((f) => f.endsWith(".md"))
      .map(async (key) => ({ key, doc: await Bun.file(DOCS + key).text() })),
  );
  // A loop of the page above gives the table's name.
  const told = guides.map((g) =>
    g.key === "local-copy.md" ? { ...g, given: "declare const name: EndpointName;" } : g,
  );
  const whole = [...told, { key: "README", doc: await packageFile("README.md") }];
  const wrong = exampleErrors(whole);
  // Before and after in one block: two games of the same name.
  expect(wrong.filter((e) => !/^migrating\.md: Cannot redeclare .*'game'/.test(e))).toEqual([]);
  expect(notImported(whole)).toEqual([]);
});

test("the files a guide gives make an app that compiles", async () => {
  const all = await Promise.all(
    (await guides()).map(async (g) => [g.slug, await guideText(g.slug)] as const),
  );
  const apps = all.filter(([, md]) => appFiles(md).size);
  expect(apps.map(([slug]) => slug)).toContain("nextjs");
  expect(apps.flatMap(([slug, md]) => appErrors(md).map((e) => `${slug}: ${e}`))).toEqual([]);
  // It reads the files together: a field one of them no longer selects is missed by the other.
  const nextjs = all.find(([slug]) => slug === "nextjs")?.[1] ?? "";
  expect(appErrors(nextjs.replace('"summary", ', ""))).toEqual([
    expect.stringMatching(/^app\/games\/\[slug\]\/page\.tsx:\d+ Property 'summary' does not exist/),
  ]);
});

test("a page of functions is written whole: no empty type, no internal name", async () => {
  for (const t of TOPICS.flatMap((g) => g.topics)) {
    const text = (await topicText(t.slug, false)).replace(/```[\s\S]*?```/g, "");
    const page = await topicText(t.slug, true);
    expect(page).not.toMatch(/\bundefined<|\[object/);
    expect(text).not.toMatch(/undefined\b(?! |`|,|\.)|(?<!`)``(?!`)|Requires<|\[object/);
  }
});

test("every page of functions leads to the guide that teaches it", async () => {
  const known = await taught();
  const read = TOPICS.flatMap((g) => g.topics.flatMap((t) => (t.read.length ? t.read : [`${t.slug}: none`])));
  expect(read.filter((at) => !known.has(`/guides/${at}`))).toEqual([]);
});

test("a function's line in the list is its first sentence", () => {
  const of = (name: string) => summary(all.find((e) => e.name === name) as Entry);
  expect(of("releaseDate")).toBe("The release date to show for a game, with its precision and status.");
});
