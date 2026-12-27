// The code beside igdb-kit's, under the tabs of an example: what it asks IGDB
// for, what it gives, what it compiles to and what a cache saves are what the
// page says.
import { expect, spyOn, test } from "bun:test";
import ts from "typescript-5.9";
import { memoryCache } from "../../packages/igdb-kit/src/index";
import { codeErrors } from "../scripts/guide-app.ts";
import { clientOn, codeOf, keyOf, kitScope, NAMES, pretend, run, triedOf } from "../scripts/hand-run.ts";
import { BY_HAND } from "./by-hand";
import { HANDS } from "./by-hand.gen";
import { ROWS } from "./by-hand-rows";
import { DEMOS } from "./demos";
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
async function on(code: (network: typeof fetch) => Promise<unknown>, any?: number) {
  const { asked, fetch } = pretend({ any });
  const given = await code(fetch);
  return { asked: asked.map(line).toSorted(), given };
}
/** What an example's page shows: igdb-kit's code, then the one by hand. */
const kit = (name: string, any?: number) =>
  on(
    async (fetch) => (await run(await codeOf(name), kitScope(clientOn(fetch)), DEMOS[name]?.answer)).value,
    any,
  );
const hand = (name: string, any?: number) =>
  on(async (fetch) => (await run(fetchOf(name), { fetch }, DEMOS[name]?.answer)).value, any);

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

test("a code by hand gives no more values than igdb-kit's", async () => {
  // A line such as rows.sort(…), alone, would be one of them under Try it.
  const values = (code: string) =>
    ts.createSourceFile("x.ts", code, ts.ScriptTarget.Latest).statements.filter(ts.isExpressionStatement)
      .length;
  for (const name of handed)
    expect([name, values(fetchOf(name)) <= Math.max(1, values(await codeOf(name)))]).toEqual([name, true]);
});

const text = (given: unknown) => JSON.stringify(plain(given) ?? null);

test("Try it runs the code its reader has, igdb-kit's and by hand", async () => {
  const same = (name: string, tried: typeof kit, shown: typeof kit) =>
    Promise.all([tried(name), shown(name)]).then(([{ asked, given }, own]) => {
      // Read in several parts, the answer names each by its text.
      const many = Array.isArray(own.given) && !Array.isArray(plain(given));
      const all = many ? Object.values(given as object) : given;
      expect([name, asked, text(all)]).toEqual([name, own.asked, text(own.given)]);
    });
  for (const name of NAMES)
    await same(name, () => on(async (fetch) => triedOf(name)?.(clientOn(fetch))), kit);
  expect(Object.keys(HANDS).toSorted()).toEqual(tabbed.filter((name) => KEPT[name]?.apart).toSorted());
  for (const [name, own] of Object.entries(HANDS)) await same(name, () => on(own as never), hand);
});

test("where one run answers for the two codes, each gives what is shown", async () => {
  for (const name of handed.filter((name) => !KEPT[name]?.apart)) {
    const [mine, own] = [await hand(name), await kit(name)];
    expect([name, mine.asked, text(mine.given)]).toEqual([name, own.asked, text(own.given)]);
  }
});

/** The ids of an answer before it, IGDB's own on the page, are not those of a pretended one. */
const anyId = (request: string) => line(request).replace(/\d+(?:,\d+)*|\bnow\b/g, "7");
/**
 * The requests that a code sends beside those its tab shows: word for word, but
 * for the numbers of one that holds an answer before it. Another answer makes
 * another request of that one.
 */
async function beside(name: string, code: typeof kit, as = (request: string) => request) {
  const [one, other] = [await code(name, 7), await code(name, 8)].map(({ asked }) => asked.map(as));
  const said = (request: string) =>
    one?.includes(request) && other?.includes(request) ? request : anyId(request);
  const shown = (KEPT[name]?.sent ?? []).map(({ path, body }) =>
    line(`${path} ${body}`.replace(/\b\d{10}\b/g, "now")),
  );
  return { sent: (one ?? []).map(said).toSorted(), shown: shown.map(said).toSorted() };
}

test("Apicalypse shows each request of the code by hand, and none that is right for a day only", async () => {
  for (const name of handed)
    if (BY_HAND[name]?.only) expect([name, wayOf(name, "apicalypse")]).toEqual([name, undefined]);
    else {
      const { sent, shown } = await beside(name, hand);
      expect([name, ...shown]).toEqual([name, ...sent]);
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
    const { sent, shown } = await beside(name, kit, (request) => {
      const [, path = "", body = ""] = /^(\S+) (.*)$/.exec(request) ?? [];
      return line(`${path} ${written(path, body)}`);
    });
    // An answer of IGDB can go on for pages, each asked for like the first.
    const first = shown.filter((request) => !request.includes(" offset "));
    const more = sent.filter((request) => !first.includes(request));
    expect([name, ...first]).toEqual([name, ...sent.filter((request) => first.includes(request))]);
    const grouped = pretend();
    await run(await codeOf(name), kitScope(clientOn(grouped.fetch, undefined, { grouped: true })));
    const leave = grouped.asked.length;
    const how = leave === sent.length ? "one by one" : leave > 1 ? "in fewer requests" : "in one request";
    // A search or a title that finds little, as here, asks for more. On IGDB each of them was one request.
    const asksMore = /\b(?:searchAll|match)\(/.test(await codeOf(name));
    if (!asksMore) expect([name, ...more]).toEqual([name]);
    expect([name, KEPT[name]?.own]).toEqual([name, asksMore ? "in one request" : how]);
    const all = KEPT[name]?.sent?.length ?? 0;
    expect([name, wayOf(name, "apicalypse")?.note]).toEqual([
      name,
      all === 1 || KEPT[name]?.own === "one by one"
        ? undefined
        : `igdb-kit sends ${all === 2 ? "both" : `the ${all}`} ${KEPT[name]?.own}`,
    ]);
  }
});

test("a code by hand that stops at 500 rows says so, where igdb-kit reads on", async () => {
  for (const name of handed) {
    const sends = async (rows: string) => {
      const { asked, fetch } = pretend({ rows });
      await run(await codeOf(name), kitScope(clientOn(fetch)));
      return asked.length;
    };
    const stops = fetchOf(name).includes("limit 500;") && !fetchOf(name).includes(" offset ");
    const readsOn = stops && (await sends("full")) > (await sends("one"));
    const note = wayOf(name, "fetch")?.note ?? "";
    expect([name, note.includes("500") && /igdb-kit.* reads (on|the next)/.test(note)]).toEqual([
      name,
      readsOn,
    ]);
  }
});

test("a row without what a function reads gives the same nothing with igdb-kit and by hand", async () => {
  // Each game has a type.
  for (const name of Object.keys(ROWS).filter((name) => name !== "fn-gameKind")) {
    const { fetch } = pretend({ rows: "bare" });
    const own = await run(await codeOf(name), kitScope(clientOn(fetch)));
    const mine = await run(fetchOf(name), { fetch });
    expect([name, text(mine.value)]).toEqual([name, text(own.value)]);
  }
});

test("a time is rounded by hand as igdb-kit rounds it", async () => {
  // Seconds, minutes, half hours under ten hours, whole hours, thousands of them.
  for (const seconds of [20, 2_700, 3_580, 5_400, 9_000, 35_900, 254_778, 5_400_000])
    expect([seconds, (await hand("fn-timeToBeat", seconds)).given]).toEqual([
      seconds,
      (await kit("fn-timeToBeat", seconds)).given,
    ]);
});

test("a code by hand never sends IGDB an empty list, or says that it is refused", async () => {
  const stops = async (code: string, scope: (network: typeof fetch) => Record<string, unknown>) =>
    run(code, scope(pretend({ rows: "none" }).fetch)).then(
      () => false,
      () => true,
    );
  const alone: string[] = [];
  for (const name of handed) {
    const kitStops = await stops(await codeOf(name), (network) => kitScope(clientOn(network)));
    if ((await stops(fetchOf(name), (network) => ({ fetch: network }))) && !kitStops) alone.push(name);
    // The list is its reader's own.
    if (/^const ids = \[/m.test(fetchOf(name)))
      expect([name, wayOf(name, "fetch")?.note]).toEqual([name, expect.stringContaining("an empty list")]);
  }
  // What is popular is never empty.
  expect(alone).toEqual(["popular", "weighted", "fn-GamesQuery.popular", "fn-GamesQuery.weightedPopular"]);
});

test("what Copy takes of Apicalypse is a request IGDB reads, or refuses", async () => {
  // A comment at its head makes IGDB answer ten rows that nobody asked for, and say nothing.
  for (const name of tabbed) {
    const code = wayOf(name, "apicalypse")?.code ?? "";
    expect([name, /^\s*(\/\/|#|\/\*)/m.test(code)]).toEqual([name, false]);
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

  const withKit = async (calls: (get: () => Promise<unknown>) => Promise<unknown>) => {
    const { asked, fetch } = pretend();
    const igdb = clientOn(fetch);
    await calls(async () => triedOf(cached)?.(igdb));
    return asked.length;
  };
  const first = await withKit((get) => get());
  // The fastest of many: another program can slow one down.
  let ms = Number.POSITIVE_INFINITY;
  const more = await withKit(async (get) => {
    await get();
    for (let i = 0; i < 50; i++) {
      const from = performance.now();
      await get();
      ms = Math.min(ms, performance.now() - from);
    }
  });
  expect([first, more - first, await withKit((get) => Promise.all([get(), get()]))]).toEqual(said);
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

test("a page gives each example a tab for each way to write it, and names what its answer is", async () => {
  const pages = await Promise.all([
    ...(await guides()).map((g) => guide(g.slug)),
    ...TOPICS.flatMap((g) => g.topics).map((t) => functionTopic(t.slug)),
    render(ENUMS_INTRO),
  ]);
  const shown = pages.flatMap((html) =>
    html.split('<div class="panel codeblock"').flatMap((block) => {
      const [, name, of] = / data-out="([^"]+)"(?: data-of="([^"]+)")?/.exec(block) ?? [];
      const [, ways] = / data-ways="([^"]+)"/.exec(block) ?? [];
      const numbers = [...block.matchAll(/"way-to">(?:<span class="n">(\d+)<\/span>)?<span>POST/g)];
      return name ? [[name, { of, ways, numbers: numbers.map(([, n]) => n) }]] : [];
    }),
  );
  const expected = NAMES.map((name) => {
    const { answer = "" } = DEMOS[name] ?? {};
    const requests = wayOf(name, "apicalypse")?.requests ?? [];
    return [
      name,
      {
        of: /^\w+$/.test(answer) ? answer : undefined,
        ways: waysOf(name).length ? ["kit", ...waysOf(name).map((w) => w.id)].join(" ") : undefined,
        numbers: requests.map((_, i) => (requests.length > 1 ? `${i + 1}` : undefined)),
      },
    ];
  });
  expect(Object.fromEntries(shown)).toEqual(Object.fromEntries(expected));
}, 20_000);
