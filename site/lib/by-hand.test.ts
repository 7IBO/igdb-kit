// The code beside igdb-kit's, under the tabs of an example: what it asks IGDB
// for, what it gives, what it compiles to and what a cache saves are what the
// page says.
import { expect, test } from "bun:test";
import { memoryCache } from "../../packages/igdb-kit/src/index";
import { codeErrors } from "../scripts/guide-app.ts";
import { clientOn, codeOf, keyOf, kitScope, NAMES, pretend, run, triedOf } from "../scripts/hand-run.ts";
import { BY_HAND } from "./by-hand";
import { HANDS } from "./by-hand.gen";
import { guides } from "./guides";
import { functionTopic, guide } from "./md";
import { plain } from "./plain";
import { TOPICS } from "./topics";
import { CACHED, KEPT, TWICE, waysOf } from "./ways";

process.env.IGDB_TOKEN ??= "token";
const tabbed = NAMES.filter((name) => waysOf(name).length);
const wayOf = (name: string, id: string) => waysOf(name).find((w) => w.id === id);
const fetchOf = (name: string) => wayOf(name, "fetch")?.code ?? "";
/** A request on one line, spaced in one way: what each writes is IGDB's same words. */
const line = (request: string) => request.replace(/\s+/g, " ").replace(/, /g, ",").trim();
/** The requests a code sends to a network where each query finds a row, and what it gives. */
async function on(code: (network: typeof fetch) => Promise<unknown>) {
  const { asked, fetch } = pretend();
  const given = await code(fetch);
  return { asked: asked.map(line).toSorted(), given: JSON.stringify(plain(given)) };
}
const hand = (name: string) =>
  on(async (fetch) => {
    const { value, names } = await run(fetchOf(name), { fetch });
    const { answer } = BY_HAND[name] ?? {};
    return answer ? names[answer] : value;
  });

test("each example ran on IGDB as it is today, else: bun scripts/by-hand.ts", async () => {
  const today = await Promise.all(NAMES.map(async (name) => [name, await keyOf(name)]));
  expect(Object.fromEntries(today)).toEqual(
    Object.fromEntries(Object.entries(KEPT).map(([name, { key }]) => [name, key])),
  );
  expect(Object.keys(BY_HAND).filter((name) => !tabbed.includes(name))).toEqual([]);
});

test("Try it runs the code its reader has, igdb-kit's and by hand", async () => {
  for (const name of NAMES) {
    const shown = await on(async (fetch) => (await run(await codeOf(name), kitScope(clientOn(fetch)))).value);
    const tried = await on(async (fetch) => triedOf(name)?.(clientOn(fetch)));
    expect([name, ...tried.asked]).toEqual([name, ...shown.asked]);
  }
  expect(Object.keys(HANDS).toSorted()).toEqual(tabbed.filter((name) => KEPT[name]?.apart).toSorted());
  for (const [name, tried] of Object.entries(HANDS))
    expect([name, ...(await on(tried as never)).asked]).toEqual([name, ...(await hand(name)).asked]);
});

test("where one run answers for the two codes, each gives what is shown", async () => {
  for (const name of tabbed.filter((name) => !KEPT[name]?.apart)) {
    const kit = await on(async (fetch) => triedOf(name)?.(clientOn(fetch)));
    expect([name, await hand(name)]).toEqual([name, kit]);
  }
});

test("Apicalypse shows each request of the code by hand, and none that is right for a day only", async () => {
  for (const name of tabbed) {
    const { asked } = await hand(name);
    const sent = KEPT[name]?.sent ?? [];
    const passes = /Date\.now/.test(fetchOf(name)) || asked.some((r) => r.startsWith("popularity"));
    expect([name, Boolean(wayOf(name, "apicalypse"))]).toEqual([name, !passes]);
    if (passes) continue;
    // A request can hold the ids of the answer before it, IGDB's own on the page.
    const any = (request: string) => line(request).replace(/\d+|\bnow\b/g, "7");
    expect([name, ...asked.map(any)]).toEqual([
      name,
      ...sent.map(({ path, body }) => any(`${path} ${body}`)).toSorted(),
    ]);
  }
});

test("a reader can copy each code: it compiles alone", () => {
  expect(codeErrors(new Map(tabbed.map((name) => [`${name}.ts`, `${fetchOf(name)}\nexport {};`])))).toEqual(
    [],
  );
}, 20_000);

test("a call asked twice costs what the page of cache() says, with igdb-kit and by hand", async () => {
  const [requests, , shared] = TWICE.map((said) => Number(/^\d+/.exec(said)?.[0] ?? 0));
  const said = [requests, 0, shared];
  const code = fetchOf(CACHED);
  const call = /await (cached\(.*\));$/.exec(code)?.[1];
  const byHand = async (calls: string) => {
    const { asked, fetch } = pretend();
    await run(code.replace(/await cached\(.*\);$/, calls), { fetch });
    return asked.length;
  };
  const once = await byHand(`await ${call};`);
  expect([
    once,
    (await byHand(`await ${call}; await ${call};`)) - once,
    await byHand(`await Promise.all([${call}, ${call}]);`),
  ]).toEqual(said);

  const kit = async (calls: (get: () => Promise<unknown>) => Promise<unknown>) => {
    const { asked, fetch } = pretend();
    const igdb = clientOn(fetch);
    await calls(async () => triedOf(CACHED)?.(igdb));
    return asked.length;
  };
  const first = await kit((get) => get());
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
  expect([first, more - first, await kit((get) => Promise.all([get(), get()]))]).toEqual(said);
  expect(ms).toBeLessThan(1);
});

/** A network whose first request to IGDB fails. */
function failing() {
  const { asked, fetch } = pretend();
  const send = async (url: string, init?: RequestInit) => {
    const res = await fetch(url, init);
    if (!url.includes("igdb") || asked.length > 1) return res;
    return Response.json([{ title: "Syntax Error", status: 400, cause: "a test" }], { status: 400 });
  };
  return { asked, fetch: send as typeof fetch };
}

test("by hand too, an error of IGDB is never read as rows", async () => {
  for (const name of tabbed)
    expect([name, await run(fetchOf(name), { fetch: failing().fetch }).catch(String)]).toEqual([
      name,
      "Error: IGDB answered 400",
    ]);
});

test("a cache keeps no error, igdb-kit's and the one by hand", async () => {
  const code = fetchOf(CACHED).replace(/await (cached\(.*\));$/, "const get = () => $1;\nget;");
  const costs = async (caller: (network: typeof fetch) => Promise<unknown>) => {
    const { asked, fetch } = failing();
    const get = (await caller(fetch)) as () => Promise<unknown>;
    const each: number[] = [];
    for (const _ of [1, 2, 3]) {
      await get().catch(() => {});
      each.push(asked.length);
    }
    return each;
  };
  // The first fails, the second asks again, the third finds its answer.
  expect(await costs(async (fetch) => (await run(code, { fetch })).value)).toEqual([1, 2, 2]);
  expect(
    await costs(async (fetch) => {
      const igdb = clientOn(fetch);
      return async () => triedOf(CACHED)?.(igdb);
    }),
  ).toEqual([1, 2, 2]);
});

test("the memory of igdb-kit's cache has the bounds its page says", async () => {
  expect(wayOf(CACHED, "fetch")?.note).toContain("1,000 answers at most, 50 MB in all");
  const left = async (entries: number, bytes: number) => {
    const cache = memoryCache();
    for (let i = 0; i < entries; i++) await cache.set(`${i}`, "x".repeat(bytes), 60_000);
    return [await cache.get("0"), await cache.get(`${entries - 1}`)].map(Boolean);
  };
  expect(await left(1000, 1)).toEqual([true, true]);
  expect(await left(1001, 1)).toEqual([false, true]);
  expect(await left(49, 1_000_000)).toEqual([true, true]);
  expect(await left(51, 1_000_000)).toEqual([false, true]);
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
    Object.fromEntries(tabbed.map((name) => [name, ["kit", ...waysOf(name).map((w) => w.id)].join(" ")])),
  );
}, 20_000);
