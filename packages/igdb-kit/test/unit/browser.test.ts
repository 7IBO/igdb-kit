import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, type Mock, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import ts from "typescript-5.9";
import type { Limiter, Priority } from "../../src";
import * as kit from "../../src";
import * as browser from "../../src/browser";
import type { IGDBProxyClientOptions } from "../../src/client";
import * as game from "../../src/game";
import { PartFile } from "../../src/query/part-file";
import { fastPauses, mockFetch } from "./helpers";

const { LocalLimiter, PopularityType } = kit;
const SRC = path.join(import.meta.dir, "../../src");

/**
 * What `igdb-kit/browser` adds to a page before its first query, once compressed. When a new method
 * passes it, its code can come later: `Parts` in src/query/parts.ts. When it is a new table of IGDB,
 * which adds some fifty bytes, raise it.
 */
const FIRST_LOAD = 30_500;

let folder: string;
beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "igdb-kit-"));
});
afterAll(() => rm(folder, { recursive: true }));

/** `file` and what it imports at once, then what these files import later. */
async function filesOf(file: string, fileOf: (from: string, to: string) => string | undefined) {
  const first = new Set<string>();
  const later = new Set<string>();
  const visit = async (file: string) => {
    if (first.has(file)) return;
    first.add(file);
    const scan = new Bun.Transpiler({ loader: file.endsWith(".ts") ? "ts" : "js" });
    for (const { path: to, kind } of scan.scanImports(await Bun.file(file).text())) {
      const imported = fileOf(file, to);
      if (imported === undefined) continue;
      if (kind === "dynamic-import") later.add(imported);
      else await visit(imported);
    }
  };
  await visit(file);
  return { first: [...first], later: [...later] };
}

const sourcesOf = (entry: string) =>
  filesOf(path.join(SRC, entry), (from, to) => {
    const file = path.join(path.dirname(from), to);
    return [`${file}.ts`, path.join(file, "index.ts")].find(existsSync);
  });

/** A page that takes `name` from a file of src, as the bundler of a site writes it. */
const build = (name: string, from: string, outdir?: string) =>
  Bun.build({
    entrypoints: ["/page.ts"],
    files: { "/page.ts": `export { ${name} } from ${JSON.stringify(path.join(SRC, from))};` },
    ...(outdir && { outdir }),
    splitting: true,
    minify: true,
    target: "browser",
  });

/** `igdb-kit/browser` in a page: the files it starts with, and the later ones. */
async function bundle(folderName: string) {
  const { outputs } = await build("createIGDB", "browser.ts", path.join(folder, folderName));
  const page = outputs.find((file) => file.kind === "entry-point")?.path ?? "";
  return { page, ...(await filesOf(page, (from, to) => path.join(path.dirname(from), to))) };
}

/** What a call throws. `expect().rejects` would never come back from a call that never ends. */
const thrownBy = (call: Promise<unknown>) =>
  Promise.race([
    call.then(
      () => "nothing",
      (error: unknown) => error,
    ),
    Bun.sleep(2_000).then(() => "it still waits"),
  ]);

describe("igdb-kit/browser", () => {
  test("a page starts with little of igdb-kit", async () => {
    const { first } = await bundle("weight");
    const code = await Promise.all(first.map((file) => Bun.file(file).text()));
    expect(gzipSync(code.join("\n")).length).toBeLessThan(FIRST_LOAD);
  });

  test("the code of a later method is not in the first files too", async () => {
    const { first, later } = await sourcesOf("browser.ts");
    expect(later).not.toEqual([]);
    expect(later.filter((file) => first.includes(file))).toEqual([]);
  });

  test("igdb-kit itself has all its code at once", async () => {
    expect((await sourcesOf("index.ts")).later).toEqual([]);
  });

  test("it exports createIGDB() alone: the rest weighs less from igdb-kit", () => {
    expect(Object.keys(browser)).toEqual(["createIGDB"]);
  });

  test("its client goes through a proxy", () => {
    const withKey = { clientId: "id", clientSecret: "secret" } as never;
    expect(() => browser.createIGDB(withKey)).toThrow("takes the address of your proxy");
    expect(() => browser.createIGDB(undefined as never)).toThrow("takes the address of your proxy");
    expect(() => browser.createIGDB({ proxyUrl: null as never })).toThrow("takes the address of your proxy");
  });
});

test("a page that takes one function of igdb-kit/game gets it alone", async () => {
  // Each gives a few names of fields. bestImageFields() alone looks for its own in the table of IGDB's.
  const lists = Object.keys(game).filter((name) => /(?<!^bestImage)Fields$/.test(name));
  const sizes = await Promise.all(
    lists.map(async (name) => {
      const { outputs } = await build(name, "game/index.ts");
      return { name, bytes: outputs[0]?.size ?? Number.NaN };
    }),
  );
  expect(sizes.filter(({ bytes }) => !(bytes < 1_500))).toEqual([]);
});

test("igdb-kit/game computes nothing as it loads that a page would have to keep", () => {
  // A bundler drops an unused call only when a mark says that it does nothing else.
  const kept: string[] = [];
  for (const name of readdirSync(path.join(SRC, "game"))) {
    const text = readFileSync(path.join(SRC, "game", name), "utf8");
    const file = ts.createSourceFile(name, text, ts.ScriptTarget.Latest);
    const look = (node: ts.Node): void => {
      if (ts.isFunctionLike(node) || ts.isTypeNode(node)) return;
      if (ts.isCallExpression(node) || (ts.isNewExpression(node) && node.arguments?.length)) {
        const call = node.getFullText(file).trim();
        if (!call.startsWith("/* @__PURE__ */")) kept.push(`${name}: ${call}`);
        return;
      }
      ts.forEachChild(node, look);
    };
    look(file);
  }
  expect(kept).toEqual([]);
});

describe("The code of a method, downloaded at its first call", () => {
  /** A client that has downloaded its first files alone; `prepare` changes the later ones. */
  async function newPage(
    name: string,
    prepare: (file: string) => Promise<unknown>,
    options: Partial<IGDBProxyClientOptions> = {},
  ) {
    const { page, later } = await bundle(name);
    await Promise.all(later.map(prepare));
    const { createIGDB }: typeof browser = await import(page);
    const { fetch, calls } = mockFetch(() => Response.json([]));
    const limiter = new LocalLimiter({ requestsPerSecond: 1000, maxConcurrent: 1000 });
    const proxyUrl = "https://app.test/igdb";
    const igdb = createIGDB({ proxyUrl, fetch, limiter, batchWindowMs: 100, ...options });
    return { igdb, calls };
  }

  let arrives: () => void;
  let asked: string[];
  beforeEach(() => {
    const { promise, resolve } = Promise.withResolvers<void>();
    asked = [];
    Object.assign(globalThis, { onItsWay: promise, asked });
    arrives = resolve;
  });
  afterEach(() => arrives()); // after a failed test too: the process would wait for it
  /** Waits for what has to happen, a second at most. */
  const until = async (happened: () => boolean) => {
    for (let ms = 0; ms < 1_000 && !happened(); ms++) await Bun.sleep(1);
  };
  /** Makes a file wait for `arrives()`, as one still on its way. */
  const onItsWay = async (file: string) =>
    Bun.write(
      file,
      `globalThis.asked.push(import.meta.url);await globalThis.onItsWay;\n${await Bun.file(file).text()}`,
    );
  /** The same for the file that exports this function, the others being there. */
  const onlyOnItsWay = (name: string) => async (file: string) =>
    new RegExp(`export ?{[^}]*\\b${name}\\b`).test(await Bun.file(file).text()) && onItsWay(file);

  test("it is asked for when the call starts, once for all", async () => {
    const { igdb } = await newPage("asked", onItsWay);
    const removed = igdb.games.removed([1]);
    await Bun.sleep(20);
    expect(asked).toEqual([]);
    arrives();
    await Promise.all([removed, igdb.genres.removed([1])]);
    await igdb.platforms.removed([1]);
    expect(asked).toHaveLength(1);
  });

  test("a query that was refused asks for none", async () => {
    const { igdb, calls } = await newPage("refused", onItsWay);
    const games = igdb.games.select("naem" as never);
    const wrong = [
      games.popular(PopularityType.IGDBPlaying),
      igdb.expand([{ id: 1, genres: [5] }], "genres", igdb.genres.limit(501)),
      igdb.batch({ genres: igdb.genres.limit(3), games, gone: igdb.games.removed([1]) }),
    ];
    const ended = await Promise.allSettled(wrong);
    expect(ended.map(({ status }) => status)).toEqual(["rejected", "rejected", "rejected"]);
    await Bun.sleep(120); // the time of a batch
    expect(asked).toEqual([]);
    expect(calls).toEqual([]);
  });

  test("when it comes soon, its requests leave with the queries of the same moment", async () => {
    const { igdb, calls } = await newPage("together", onItsWay);
    const both = Promise.all([igdb.games.popular(PopularityType.IGDBPlaying), igdb.genres.limit(3)]);
    setTimeout(arrives, 150); // after the batch would have left without it
    await both;
    expect(calls.map((call) => call.url)).toEqual(["https://app.test/igdb/multiquery"]);
  });

  test("a list changed meanwhile counts as it was at the call", async () => {
    const { igdb, calls } = await newPage("changed", onItsWay);
    const ids = [11, 12];
    const all = [
      igdb.games.removed(ids).execute(),
      igdb.genres.select("name").sync({ ids }).next(),
      igdb.covers.findByGames(ids).execute(),
    ];
    ids.length = 0;
    arrives();
    await Promise.all(all);
    expect(calls[0]?.body.match(/= \(11,12\)/g)).toHaveLength(3);
  });

  test("so do the options, and the lists they hold", async () => {
    const { igdb, calls } = await newPage("options", onItsWay);
    const options = { from: "2026-12-01", to: "2026-12-31", platforms: [48, 167] };
    const releases = igdb.games.select("name").releases(options).execute();
    options.to = "2027-12-31";
    options.platforms.length = 0;
    arrives();
    await releases;
    const asked = calls.map((call) => call.body).join("\n");
    expect(asked).toContain("(48,167)");
    expect(asked).not.toContain(String(Date.UTC(2027, 11, 31) / 1000));
  });

  test("so do the objects among its options", async () => {
    const { igdb, calls } = await newPage("select", onItsWay);
    const select: { game: ("summary" | "storyline")[] } = { game: ["summary"] };
    const hits = igdb.searchAll("Zelda", { kinds: ["game"], select }).execute();
    select.game = ["storyline"];
    arrives();
    await hits;
    const asked = calls.map((call) => call.body).join("\n");
    expect(asked).toContain("summary");
    expect(asked).not.toContain("storyline");
  });

  test("so do the options of execute()", async () => {
    const priorities: unknown[] = [];
    const limiter: Limiter = {
      acquire: async (asked) => {
        priorities.push(asked?.priority);
        return () => {};
      },
      reportRateLimited: () => {},
    };
    const { igdb } = await newPage("execute", onItsWay, { limiter });
    const options: { priority: Priority } = { priority: "background" };
    const rows = igdb.games.removed([1]).execute(options);
    options.priority = "interactive";
    arrives();
    await rows;
    expect([...new Set(priorities)]).toEqual(["background"]);
  });

  test("execute(null) is execute(), with the code on its way as with the code here", async () => {
    const { igdb } = await newPage("null", async () => {});
    for (const _ of ["first", "second"])
      expect(await igdb.covers.findByGames([1]).execute(null as never)).toEqual(new Map([[1, []]]));
    expect(await igdb.games.execute(null as never)).toEqual([]);
  });

  test("an object that holds itself is no trouble", async () => {
    const { igdb } = await newPage("itself", onItsWay);
    const entry = { name: "Zelda", shelf: {} };
    entry.shelf = { selected: entry };
    const matches = igdb.games.match(entry).execute();
    arrives();
    expect(await matches).toEqual([]);
  });

  test("a snapshot has the types of its call, from igdb-kit as from igdb-kit/browser", async () => {
    const { igdb: ofPage, calls } = await newPage("types", async () => {});
    const { fetch, calls: more } = mockFetch(() => Response.json([]));
    const whole = kit.createIGDB({ proxyUrl: "https://app.test/igdb", fetch, limiter: new LocalLimiter() });
    for (const igdb of [ofPage, whole]) {
      const options = { types: PopularityType.IGDBVisits as number, limit: 1 };
      const first = igdb.popularitySnapshot(options);
      options.types = PopularityType.IGDBPlaying;
      await Promise.all([first.next(), igdb.popularitySnapshot(options).next()]);
    }
    for (const { body } of [calls, more].map((all) => all[0] ?? { body: "" }))
      expect(body.match(/popularity_type = \d+/g)).toEqual(["popularity_type = 1", "popularity_type = 3"]);
  });

  describe("of the webhooks", () => {
    const webhook = { id: 7, url: "https://x.test/h", sub_category: 0, created_at: 1, updated_at: 2 };
    const options = { url: "https://x.test/h", secret: "s" };
    const calls: Record<keyof kit.Webhooks, (webhooks: kit.Webhooks) => Promise<unknown>> = {
      register: (webhooks) => webhooks.register("games", { ...options, operation: "create" }),
      ensure: (webhooks) => webhooks.ensure({ ...options, endpoints: ["games", "covers"] }),
      list: (webhooks) => webhooks.list(),
      get: (webhooks) => webhooks.get(7),
      delete: (webhooks) => webhooks.delete(7),
      test: (webhooks) => webhooks.test("games", 7, 1942),
    };

    test("each method sends and gives what igdb-kit's does", async () => {
      const [ofPage, whole] = [
        mockFetch(() => Response.json([webhook])),
        mockFetch(() => Response.json([webhook])),
      ];
      const { igdb } = await newPage("webhooks", async () => {}, { fetch: ofPage.fetch });
      const { fetch } = whole;
      const other = kit.createIGDB({ proxyUrl: "https://app.test/igdb", fetch, limiter: new LocalLimiter() });
      expect(other.webhooks).toBeInstanceOf(kit.Webhooks);
      for (const call of Object.values(calls))
        expect(await call(igdb.webhooks)).toEqual(await call(other.webhooks));
      const sent = ({ calls }: typeof whole) =>
        calls.map(({ url, body, headers }) => ({ url, body, headers }));
      expect(sent(ofPage)).toEqual(sent(whole));
      expect(whole.calls).toHaveLength(11);
    });

    test("comes at the first call, which sends what it was given then", async () => {
      const { igdb, calls } = await newPage("webhooks-late", onItsWay);
      const endpoints: ("games" | "covers")[] = ["games"];
      const registered = igdb.webhooks.ensure({ ...options, endpoints, operations: ["create"] });
      endpoints.push("covers");
      await until(() => asked.length > 0);
      expect(calls).toEqual([]);
      arrives();
      await expect(registered).rejects.toThrow("IGDB returned no webhook");
      expect(calls.map((call) => call.url)).toEqual(["https://app.test/igdb/games/webhooks"]);
    });
  });

  test("it is waited for no longer than an answer", async () => {
    const { igdb } = await newPage("late", onItsWay, { attemptTimeoutMs: 30 });
    expect(await thrownBy(igdb.games.removed([1]).execute())).toMatchObject({ name: "NetworkError" });
  });

  type Client = ReturnType<typeof browser.createIGDB>;
  const calls: Record<string, (igdb: Client, signal: AbortSignal) => Promise<unknown>> = {
    "removed()": (igdb, signal) => igdb.games.removed([1]).execute({ signal }),
    "sync()": (igdb, signal) => igdb.games.sync({ signal }).next(),
    "popularitySnapshot()": (igdb, signal) => igdb.popularitySnapshot({ signal }).next(),
    "a studio's name": (igdb, signal) =>
      igdb.games.where((g) => g.developedBy("Nintendo")).execute({ signal }),
    "a studio's name under releases()": (igdb, signal) =>
      igdb.games
        .where((g) => g.developedBy("Nintendo"))
        .releases({ from: "2026-12-01", to: "2026-12-31" })
        .execute({ signal }),
  };
  for (const [name, call] of Object.entries(calls))
    test(`given up while it comes: ${name}`, async () => {
      const late = name.includes("name") ? onlyOnItsWay("idsNamed") : onItsWay;
      const { igdb, calls } = await newPage(`aborted-${name.replace(/\W/g, "")}`, late);
      const visit = new AbortController();
      const rows = call(igdb, visit.signal);
      await until(() => asked.length > 0);
      visit.abort(new Error("the visitor left"));
      expect(await thrownBy(rows)).toMatchObject({ message: "the visitor left" });
      arrives();
      await Bun.sleep(150);
      expect(calls).toEqual([]);
    });

  test("given up while the code for a platform's name comes, the rest of match() being there", async () => {
    const late = onlyOnItsWay("idsNamed");
    const { igdb, calls } = await newPage("aborted-platform", late, { batchWindowMs: 1 });
    const visit = new AbortController();
    const asked = { name: "Zelda", platforms: ["PlayStation 5"] };
    const matches = igdb.games.match(asked).execute({ signal: visit.signal });
    await until(() => calls.length > 0);
    await Bun.sleep(20);
    visit.abort(new Error("the visitor left"));
    expect(await thrownBy(matches)).toMatchObject({ message: "the visitor left" });
  });
});

describe("A download that fails", () => {
  fastPauses();
  const hold = <T>(work: Promise<T>) => work;
  const wait = { signal: undefined, timeoutMs: 45_000, hold };
  /** A file whose downloads give these answers, one after the other; the last one again and again. */
  function partOf(...answers: (() => Promise<string | undefined>)[]) {
    const asked: number[] = [];
    const part = new PartFile(() => {
      const answer = answers[Math.min(asked.length, answers.length - 1)];
      asked.push(Date.now());
      return answer?.() as Promise<string>;
    });
    return { part, asked };
  }
  const code = async () => "the code";
  const offline = () => Promise.reject(new TypeError("Failed to fetch"));

  test("is asked again three times, in three seconds and a half", async () => {
    const { calls } = (setTimeout as unknown as Mock<typeof setTimeout>).mock;
    const before = calls.length;
    const { part, asked } = partOf(offline, offline, offline, code);
    expect(await part.load(wait)).toBe("the code");
    expect(asked).toHaveLength(4);
    expect(part.here).toBe("the code");
    expect(calls.slice(before).map(([, ms]) => ms)).toEqual([500, 1_000, 2_000]);
  });

  test("then says what to do, and is asked again by the next call", async () => {
    const { part, asked } = partOf(offline, offline, offline, offline, code);
    await expect(part.load(wait)).rejects.toMatchObject({
      name: "NetworkError",
      message: expect.stringMatching(
        /reload the page\. In a service worker, import createIGDB\(\) from igdb-kit$/,
      ),
      cause: new TypeError("Failed to fetch"),
    });
    expect(asked).toHaveLength(4);
    expect(await part.load(wait)).toBe("the code");
  });

  test("counts as failed when it gives nothing", async () => {
    const { part } = partOf(async () => undefined, code);
    expect(await part.load(wait)).toBe("the code");
  });

  const never = () => new Promise<string>(() => {});
  test("does not hold a call for ever", async () => {
    for (const signal of [undefined, new AbortController().signal]) {
      const { part } = partOf(never);
      expect(await thrownBy(part.load({ ...wait, signal, timeoutMs: 20 }))).toMatchObject({
        name: "NetworkError",
        cause: { name: "TimeoutError" },
      });
    }
  });

  test("holds the queries of the page no longer than its call", async () => {
    let held = 0;
    const hold = <T>(work: Promise<T>) => {
      held++;
      return work.finally(() => held--);
    };
    const { part } = partOf(never);
    const visit = new AbortController();
    const calls = [
      part.load({ ...wait, hold, timeoutMs: 20 }),
      part.load({ ...wait, hold, signal: visit.signal }),
    ];
    expect(held).toBe(2);
    visit.abort(new Error("the visitor left"));
    await Promise.allSettled(calls);
    expect(held).toBe(0);
  });

  test("goes on for the others when a call gives up", async () => {
    const { part, asked } = partOf(offline, code);
    const visit = new AbortController();
    const [left, stayed] = [part.load({ ...wait, signal: visit.signal }), part.load(wait)];
    visit.abort(new Error("the visitor left"));
    await expect(left).rejects.toThrow("the visitor left");
    expect(await stayed).toBe("the code");
    await expect(part.load({ ...wait, signal: visit.signal })).rejects.toThrow("the visitor left");
    expect(asked).toHaveLength(2);
  });
});
