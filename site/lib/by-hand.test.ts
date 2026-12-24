// The code beside igdb-kit's, under the tabs of an example: what it asks IGDB
// for, what it compiles to and what a cache saves are what the page says.
import { expect, test } from "bun:test";
import { createIGDB } from "../../packages/igdb-kit/src/index";
import { codeErrors } from "../scripts/guide-app.ts";
import { keyOf, run } from "../scripts/hand-run.ts";
import { BY_HAND } from "./by-hand";
import { HANDS } from "./by-hand.gen";
import { EXAMPLES } from "./examples.gen";
import { guides } from "./guides";
import { functionTopic, guide } from "./md";
import { TOPICS } from "./topics";
import { KEPT, TWICE, waysOf } from "./ways";

const names = Object.keys(KEPT);
const fetchOf = (name: string) => waysOf(name).find((w) => w.id === "fetch")?.code ?? "";
/** A network that answers every request with the same rows, and writes down those to IGDB. */
function network(rows: unknown = []) {
  const asked: string[] = [];
  const send = async (url: string, init?: RequestInit) => {
    const path = url.split("https://api.igdb.com/v4/")[1];
    if (!path) return Response.json({ access_token: "" });
    asked.push(`${path} ${init?.body}`);
    return Response.json(rows);
  };
  return { asked, send };
}
/** A request on one line, whatever the second it was written in. */
const line = (request = "") =>
  request
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\d{10}\b/g, "now");

test("each code ran on IGDB beside igdb-kit's as it is today, else: bun scripts/by-hand.ts", async () => {
  const today = await Promise.all(names.map(async (name) => [name, await keyOf(name)]));
  expect(today).toEqual(names.map((name) => [name, KEPT[name]?.key]));
  expect(Object.keys(BY_HAND).filter((name) => !KEPT[name])).toEqual([]);
});

test("the request a code sends is the one its answer and the tab beside it show", async () => {
  for (const name of names) {
    const { asked, send } = network();
    // No row comes back: a code that reads one stops there.
    await run(fetchOf(name), send).catch(() => {});
    const { path, body } = KEPT[name]?.sent[0] ?? {};
    expect([name, line(asked[0])]).toEqual([name, line(`${path} ${body}`)]);
  }
});

test("the docs' server runs the code its reader has", async () => {
  expect(Object.keys(HANDS)).toEqual(names.filter((name) => KEPT[name]?.apart));
  for (const [name, hand] of Object.entries(HANDS)) {
    const [theirs, ours] = [network(), network()];
    await run(fetchOf(name), theirs.send).catch(() => {});
    await hand(ours.send).catch(() => {});
    expect([name, ...ours.asked.map(line)]).toEqual([name, ...theirs.asked.map(line)]);
  }
});

test("a reader can copy each code: it compiles alone", () => {
  expect(codeErrors(new Map(names.map((name) => [`${name}.ts`, `${fetchOf(name)}\nexport {};`])))).toEqual(
    [],
  );
}, 20_000);

test("a call asked twice costs what the page of cache() says, with igdb-kit and by hand", async () => {
  const code = fetchOf("fn-Query.cache");
  const call = /await (cached\(.*\));$/.exec(code)?.[1];
  const byHand = async (calls: string) => {
    const { asked, send } = network([{ id: 4 }]);
    await run(code.replace(/await cached\(.*\);$/, calls), send);
    return asked.length;
  };
  const kit = async (calls: (get: () => Promise<unknown>) => Promise<unknown>) => {
    const { asked, send } = network([{ id: 4 }]);
    const igdb = createIGDB({ clientId: "id", accessToken: "token", fetch: send as typeof fetch });
    await calls(async () => EXAMPLES["Query.cache"]?.run(igdb));
    return asked.length;
  };
  const requests = (said: string) => Number(/^\d+/.exec(said)?.[0] ?? 0);
  const [once, twice, atOnce] = [
    await byHand(`await ${call};`),
    await byHand(`await ${call}; await ${call};`),
    await byHand(`await Promise.all([${call}, ${call}]);`),
  ];
  expect([once, twice - once, atOnce]).toEqual(TWICE.fetch.map(requests));
  const one = await kit((get) => get());
  // The fastest of many: another program can slow one down.
  let ms = Number.POSITIVE_INFINITY;
  const more = await kit(async (get) => {
    await get();
    for (let i = 0; i < 50; i++) {
      const from = performance.now();
      await get();
      ms = Math.min(ms, performance.now() - from);
    }
  });
  const both = await kit((get) => Promise.all([get(), get()]));
  expect([one, more - one, both]).toEqual(TWICE.kit.map(requests));
  expect(ms).toBeLessThan(1);
});

test("a page gives each of these examples a tab for each way to write it, igdb-kit's first", async () => {
  const pages = await Promise.all([
    ...(await guides()).map((g) => guide(g.slug)),
    ...TOPICS.flatMap((g) => g.topics).map((t) => functionTopic(t.slug)),
  ]);
  const shown = pages.flatMap((html) =>
    [...html.matchAll(/ data-ways="([^"]+)"[\s\S]*? data-out="([^"]+)"/g)].map(([, ways, name]) => [
      name,
      ways,
    ]),
  );
  expect(Object.fromEntries(shown)).toEqual(
    Object.fromEntries(names.map((name) => [name, ["kit", ...waysOf(name).map((w) => w.id)].join(" ")])),
  );
}, 20_000);
