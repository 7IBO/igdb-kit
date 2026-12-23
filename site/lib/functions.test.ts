import { expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { exampleErrors, functions } from "../scripts/functions.ts";
import { type Entry, LEFT_OUT, summary, TOPICS, topicText } from "./functions";
import { DOCS, taught } from "./md";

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
  const wrong = exampleErrors([
    ...told,
    { key: "README", doc: await Bun.file(`${DOCS}../README.md`).text() },
  ]);
  // Before and after in one block: two games of the same name.
  expect(wrong.filter((e) => !/^migrating\.md: Cannot redeclare .*'game'/.test(e))).toEqual([]);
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
