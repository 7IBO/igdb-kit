// The code beside igdb-kit's, under the tabs of an example: what it asks IGDB
// for, what it gives, what it compiles to and what a cache saves are what the
// page says.
import { expect, spyOn, test } from "bun:test";
import { memoryCache } from "../../packages/igdb-kit/src/index";
import { codeErrors } from "../scripts/guide-app.ts";
import { clientOn, codeOf, keyOf, kitScope, NAMES, pretend, run, triedOf } from "../scripts/hand-run.ts";
import { BY_HAND } from "./by-hand";
import { HANDS } from "./by-hand.gen";
import { ENUMS_INTRO } from "./enums";
import { guides } from "./guides";
import { functionTopic, guide, render } from "./md";
import { plain } from "./plain";
import { TOPICS } from "./topics";
import { ALONE, asShown, CACHED, KEPT, TWICE, waysOf, written } from "./ways";

process.env.IGDB_TOKEN ??= "token";
const wayOf = (name: string, id: string) => waysOf(name).find((w) => w.id === id);
const tabbed = NAMES.filter((name) => waysOf(name).length);
/** Those that are written by hand too: the others have igdb-kit's own requests under Apicalypse. */
const handed = tabbed.filter((name) => wayOf(name, "fetch"));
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
  on(async (fetch) => (await run(fetchOf(name), { fetch }, BY_HAND[name]?.answer)).value);

test("each example ran on IGDB as it is today, else: bun scripts/by-hand.ts", async () => {
  const today = await Promise.all(NAMES.map(async (name) => [name, await keyOf(name)]));
  expect(Object.fromEntries(today)).toEqual(
    Object.fromEntries(Object.entries(KEPT).map(([name, { key }]) => [name, key])),
  );
  expect(Object.keys(BY_HAND).filter((name) => !handed.includes(name))).toEqual([]);
});

test("each example has a tab beside igdb-kit's, but those that say why not", () => {
  expect(NAMES.filter((name) => !tabbed.includes(name)).toSorted()).toEqual(Object.keys(ALONE).toSorted());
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
  for (const name of handed.filter((name) => !KEPT[name]?.apart)) {
    const kit = await on(async (fetch) => triedOf(name)?.(clientOn(fetch)));
    expect([name, await hand(name)]).toEqual([name, kit]);
  }
});

/** A request can hold the ids of the answer before it, IGDB's own on the page. */
const anyId = (request: string) => line(request).replace(/\d+(?:,\d+)*|\bnow\b/g, "7");
const shownBy = (name: string) =>
  (KEPT[name]?.sent ?? []).map(({ path, body }) => anyId(`${path} ${body}`)).toSorted();

test("Apicalypse shows each request of the code by hand, and none that is right for a day only", async () => {
  for (const name of handed) {
    const { asked } = await hand(name);
    if (BY_HAND[name]?.only) expect([name, wayOf(name, "apicalypse")]).toEqual([name, undefined]);
    else expect([name, ...asked.map(anyId)]).toEqual([name, ...shownBy(name)]);
  }
});

test("Apicalypse shows no request that is right for a day only", async () => {
  const textsAt = async (name: string, time: number) => {
    const { fetch } = pretend();
    const texts: string[] = [];
    const clock = spyOn(Date, "now").mockReturnValue(time);
    const network = (url: string, init?: RequestInit) => {
      texts.push(`${url} ${init?.body}`);
      return fetch(url, init);
    };
    await run(await codeOf(name), kitScope(clientOn(network as typeof globalThis.fetch)));
    clock.mockRestore();
    return texts.toSorted();
  };
  for (const name of tabbed.filter((name) => wayOf(name, "apicalypse"))) {
    // A list of ids longer than a reader writes is an answer of that day too, and so is what is popular.
    for (const { path, body } of KEPT[name]?.sent ?? [])
      expect([name, `${path} ${body}`]).not.toEqual([
        name,
        expect.stringMatching(/^popularity|\((?:\d+,){15}/),
      ]);
    expect([name, ...(await textsAt(name, Date.UTC(2027, 0, 15)))]).toEqual([
      name,
      ...(await textsAt(name, Date.UTC(2028, 5, 1))),
    ]);
  }
});

test("else it shows igdb-kit's own, and says how they leave", async () => {
  for (const name of tabbed.filter((name) => !handed.includes(name))) {
    const code = await codeOf(name);
    const sent = async (grouped: boolean) =>
      (await on((fetch) => run(code, kitScope(clientOn(fetch, undefined, { grouped }))))).asked;
    const alone = (await sent(false)).map((request) => {
      const [, path = "", body = ""] = /^(\S+) (.*)$/.exec(request) ?? [];
      return anyId(`${path} ${written(path, body)}`);
    });
    // An answer of IGDB can go on for pages, each asked for like the first.
    const first = shownBy(name).filter((request) => !request.includes(" offset "));
    const more = alone.filter((request) => !first.includes(request));
    expect([name, ...first]).toEqual([
      name,
      ...alone.filter((request) => first.includes(request)).toSorted(),
    ]);
    const requests = (await sent(true)).length;
    const how =
      requests === alone.length ? "one by one" : requests > 1 ? "in fewer requests" : "in one request";
    // A search that finds little, as here, asks other tables too.
    if (more.length) expect(code).toContain("searchAll(");
    else expect([name, KEPT[name]?.own]).toEqual([name, how]);
  }
});

test("the answers stand in the order of the requests over them", () => {
  for (const name of tabbed) {
    const sent = KEPT[name]?.sent ?? [];
    expect([name, ...asShown(name, sent.toReversed())]).toEqual([name, ...sent]);
  }
  // One that IGDB has changed since keeps its place, one that nobody foresaw comes last.
  const [companies, games] = KEPT["fn-GameFilters.developedBy"]?.sent ?? [];
  const since = { path: "games", body: games?.body.replace("(1012)", "(1012,7)") ?? "" };
  const other = { path: "genres", body: "fields name;" };
  expect(asShown("fn-GameFilters.developedBy", [other, since, companies as typeof other])).toEqual([
    companies as typeof other,
    since,
    other,
  ]);
});

test("a reader can copy each code: it compiles alone", () => {
  const files = (names: string[]) =>
    new Map(names.map((name) => [`${name}.ts`, `${fetchOf(name)}\nexport {};`]));
  expect(codeErrors(files(handed))).toEqual([]);
  // In a server that has not the types of a browser, an answer is unknown until its code says what it holds.
  expect(
    codeErrors(files(handed.filter((name) => fetchOf(name).includes(" as "))), { browser: false }),
  ).toEqual([]);
}, 20_000);

test("a call asked twice costs what the page of cache() says, with igdb-kit and by hand", async () => {
  const [requests, , shared] = TWICE.map((said) => Number(/^\d+/.exec(said)?.[0] ?? 0));
  const said = [requests, 0, shared];
  const [cached = "", keep = ""] = CACHED;
  const code = fetchOf(cached);
  // The guide's own keeps its answer the same way.
  const whatFor = /\n\n[^\n]*cached\(.*\);$/;
  expect(fetchOf(keep).replace(whatFor, "")).toBe(code.replace(whatFor, ""));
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
    await calls(async () => triedOf(cached)?.(igdb));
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
  let failed = false;
  const send = async (url: string, init?: RequestInit) => {
    const fails = !failed && url.includes("igdb");
    failed ||= fails;
    const res = await fetch(url, init);
    if (!fails) return res;
    return Response.json([{ title: "Syntax Error", status: 400, cause: "a test" }], { status: 400 });
  };
  return { asked, fetch: send as typeof fetch };
}

test("by hand too, an error of IGDB is never read as rows", async () => {
  for (const name of handed)
    expect([name, await run(fetchOf(name), { fetch: failing().fetch }).catch(String)]).toEqual([
      name,
      "Error: IGDB answered 400",
    ]);
});

test("a cache keeps no error, igdb-kit's and the one by hand", async () => {
  const [cached = ""] = CACHED;
  const code = fetchOf(cached).replace(/await (cached\(.*\));$/, "const get = () => $1;\nget;");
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
      return async () => triedOf(cached)?.(igdb);
    }),
  ).toEqual([1, 2, 2]);
});

test("the memory of igdb-kit's cache has the bounds its page says", async () => {
  for (const name of CACHED)
    expect(wayOf(name, "fetch")?.note).toContain("1,000 answers at most, 50 MB in all");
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
    render(ENUMS_INTRO),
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
