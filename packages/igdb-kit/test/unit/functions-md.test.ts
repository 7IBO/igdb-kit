import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { type Entry, keyOf, summary, topicModules } from "../../scripts/functions/entry";
import { exampleErrors, notImported } from "../../scripts/functions/examples";
import { functions } from "../../scripts/functions/read";
import { LEFT_OUT, TOPICS } from "../../scripts/functions/topics";
import { functionsMarkdown } from "../../scripts/functions-md";
import * as kit from "../../src/index";

// functions.md, and what the docs site shows of each function, are written from the comments of the
// source: these tests hold the comments.
const root = join(import.meta.dir, "../..");
const read = (file: string) => readFileSync(join(root, file), "utf8").replace(/\r\n/g, "\n");

const all = functions();
const items = TOPICS.flatMap((g) => g.topics.flatMap((t) => t.items.flatMap((i) => i.split(" "))));
const covered = (e: Entry, by: string[]) =>
  by.includes(keyOf(e)) || (e.of !== undefined && by.includes(`${e.of}.*`));
const told = all.filter((e) => covered(e, items));

test("every function and method is under one topic, or left out for a reason", () => {
  const left = Object.keys(LEFT_OUT);
  expect(all.filter((e) => !covered(e, items) && !covered(e, left)).map(keyOf)).toEqual([]);
  expect(items.filter((i, at) => items.indexOf(i) !== at)).toEqual([]);
  // Nothing named that is gone.
  const known = new Set(all.flatMap((e) => [keyOf(e), `${e.of}.*`]));
  expect([...items, ...left].filter((i) => !known.has(i))).toEqual([]);
});

test("what few readers need comes last on its page", () => {
  const topics = TOPICS.flatMap((g) => g.topics).filter((t) => t.rare);
  expect(topics.map((t) => t.items.slice(-(t.rare?.length ?? 0)))).toEqual(topics.map((t) => t.rare ?? []));
});

test("a page names the module of its common functions, then each function that comes from another", () => {
  for (const topic of TOPICS.flatMap((g) => g.topics)) {
    const { main, others } = topicModules(topic, all);
    const named = topic.items.flatMap((i) => all.filter((e) => keyOf(e) === i.split(" ")[0]));
    const elsewhere = named.filter((e) => e.kind !== "method" && e.from !== main);
    for (const e of elsewhere) expect(others).toMatch(new RegExp(`\\b${e.name}\\b.* from \`${e.from}\``));
    expect(others === "").toBe(elsewhere.length === 0);
  }
  const from = (slug: string) =>
    topicModules(
      TOPICS.flatMap((g) => g.topics).find((t) => t.slug === slug) as (typeof TOPICS)[0]["topics"][0],
      all,
    );
  expect(from("schema").main).toBe("igdb-kit/schema");
  expect(from("stores").others).toContain("`RedisLimiter` and `redisCommand()` from `igdb-kit/redis`");
});

test("a parameter that is a text or a function says the function: a reader writes where((g) => …)", () => {
  const built = all.flatMap((e) => e.params.filter((p) => p.from).map((p) => [keyOf(e), p.name, p.from]));
  expect(built).toEqual([["Query.where", "condition", ["fields"]]]);
});

test("functions.md is written from the comments of today", () => {
  // After a change of a comment: bun run codegen
  expect(read("functions.md")).toBe(functionsMarkdown());
});

test("every function says what it does, in a first sentence that stands alone", () => {
  expect(told.filter((e) => !e.doc && !e.deprecated).map(keyOf)).toEqual([]);
  // The code, the parentheses and the quotes it opens are closed, and it does not stop on a colon.
  const open = (t: string) =>
    t.split("`").length % 2 === 0 ||
    t.split('"').length % 2 === 0 ||
    t.split("(").length !== t.split(")").length ||
    /[:,]\.$/.test(t);
  expect(
    told
      .filter((e) => e.doc)
      .map(summary)
      .filter(open),
  ).toEqual([]);
  expect(summary(told.find((e) => e.name === "releaseDate") as Entry)).toBe(
    "The release date to show for a game, with its precision and status.",
  );
});

test("every option and every key of an answer says what it is", () => {
  const empty = told
    .filter((e) => !/Filter$/.test(e.of ?? ""))
    .flatMap((e) =>
      [...e.params.flatMap((p) => p.members ?? []), ...(e.givesName === "QueryOf" ? [] : (e.gives ?? []))]
        .filter((m) => !m.doc)
        .map((m) => `${keyOf(e)} ${m.name}`),
    );
  expect(empty).toEqual([]);
});

test("an enum's value named in a comment is one igdb-kit has", () => {
  const enums = kit as unknown as Record<string, object | undefined>;
  const named = [...JSON.stringify(all).matchAll(/`([A-Z]\w+)\.([A-Z]\w+)`/g)].filter(
    ([, name = ""]) => enums[name],
  );
  expect(named.length).toBeGreaterThan(5);
  expect(named.filter(([, name = "", key = ""]) => !(key in (enums[name] ?? {}))).map(([t]) => t)).toEqual(
    [],
  );
});

/** TypeScript reads the whole library: a second alone, over Bun's five on a busy machine. */
const COMPILED_MS = 60_000;

test(
  "the examples of the comments compile",
  () => {
    expect(exampleErrors()).toEqual([]);
  },
  COMPILED_MS,
);

test(
  "the examples of the guides and of the README compile",
  () => {
    const texts = ["README.md", ...readdirSync(join(root, "docs")).map((f) => `docs/${f}`)].map((key) => ({
      key,
      doc: read(key),
    }));
    expect(exampleErrors(texts)).toEqual([]);
    expect(notImported(texts)).toEqual([]);
  },
  COMPILED_MS,
);

test(
  "an example with a wrong import is refused",
  () => {
    const page = 'import { createIGDB } from "igdb-kit/browser";';
    const texts = [
      page.replace("browser", "browsr"),
      page.replace("createIGDB", "imageUrls"),
      `${page}\ncreateIGDB({ clientId: "id", clientSecret: "secret" });`,
      `${page}\ncreateIGDB({ proxyUrl: "/api/igdb" });`,
      'import { ja } from "igdb-kit/i18n/ja";',
    ].map((code, at) => ({ key: `example ${at}`, doc: `\`\`\`ts\n${code}\n\`\`\`` }));
    expect(exampleErrors(texts)).toEqual([
      "example 0: createIGDB is not in igdb-kit/browsr",
      "example 1: imageUrls is not in igdb-kit/browser",
      // The createIGDB() of igdb-kit takes these two, the one of a page neither.
      expect.stringMatching(/^example 2: .*clientId/),
      expect.stringMatching(/^example 2: .*clientSecret/),
    ]);
  },
  COMPILED_MS,
);
