import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import * as kit from "../../src";
import * as browser from "../../src/browser";
import { PartFile } from "../../src/query/part-file";
import { fastPauses, mockFetch } from "./helpers";

const { LocalLimiter, PopularityType } = kit;
const SRC = path.join(import.meta.dir, "../../src");

/**
 * What igdb-kit adds to a page before its first query, once compressed. When a new method passes it,
 * its code can come later: `Parts` in src/query/parts.ts. When it is a new table of IGDB, which adds
 * some fifty bytes, raise it.
 */
const FIRST_LOAD = 30_000;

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

/** `igdb-kit/browser` as the bundler of a site writes it: the files a page starts with, and the later ones. */
async function bundle(name: string) {
  const { outputs } = await Bun.build({
    entrypoints: ["/page.ts"],
    files: { "/page.ts": `export { createIGDB } from ${JSON.stringify(path.join(SRC, "browser.ts"))};` },
    outdir: path.join(folder, name),
    splitting: true,
    minify: true,
    target: "browser",
  });
  const page = outputs.find((file) => file.kind === "entry-point")?.path ?? "";
  return { page, ...(await filesOf(page, (from, to) => path.join(path.dirname(from), to))) };
}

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

  test("it exports what igdb-kit exports", () => {
    expect(Object.keys(browser).sort()).toEqual(Object.keys(kit).sort());
  });

  test("its client goes through a proxy", () => {
    const withKey = { clientId: "id", clientSecret: "secret" } as never;
    expect(() => browser.createIGDB(withKey)).toThrow("takes the address of your proxy");
    expect(() => browser.createIGDB(undefined as never)).toThrow("takes the address of your proxy");
  });
});

describe("The code of a method, downloaded at its first call", () => {
  /** A client that has downloaded its first files alone; `prepare` changes the later ones. */
  async function newPage(name: string, prepare: (file: string) => Promise<unknown>) {
    const { page, later } = await bundle(name);
    await Promise.all(later.map(prepare));
    const { createIGDB }: typeof browser = await import(page);
    const { fetch, calls } = mockFetch(() => Response.json([]));
    const limiter = new LocalLimiter({ requestsPerSecond: 1000, maxConcurrent: 1000 });
    const igdb = createIGDB({ proxyUrl: "https://app.test/igdb", fetch, limiter, batchWindowMs: 100 });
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
  const oneAsked = async () => {
    while (!asked.length) await Bun.sleep(1);
  };
  /** Makes a file wait for `arrives()`, as one still on its way. */
  const onItsWay = async (file: string) =>
    Bun.write(
      file,
      `globalThis.asked.push(import.meta.url);await globalThis.onItsWay;\n${await Bun.file(file).text()}`,
    );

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

  type Client = ReturnType<typeof browser.createIGDB>;
  const calls: Record<string, (igdb: Client, signal: AbortSignal) => Promise<unknown>> = {
    "removed()": (igdb, signal) => igdb.games.removed([1]).execute({ signal }),
    "sync()": (igdb, signal) => igdb.games.sync({ signal }).next(),
    "popularitySnapshot()": (igdb, signal) => igdb.popularitySnapshot({ signal }).next(),
    "a studio's name": (igdb, signal) =>
      igdb.games.where((g) => g.developedBy("Nintendo")).execute({ signal }),
  };
  for (const [name, call] of Object.entries(calls))
    test(`given up while it comes: ${name}`, async () => {
      const { igdb, calls } = await newPage(`aborted-${name.replace(/\W/g, "")}`, onItsWay);
      const visit = new AbortController();
      const rows = call(igdb, visit.signal);
      await oneAsked();
      visit.abort(new Error("the visitor left"));
      await expect(rows).rejects.toThrow("the visitor left");
      arrives();
      await Bun.sleep(150);
      expect(calls).toEqual([]);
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

  test("is asked again three times", async () => {
    const { part, asked } = partOf(offline, offline, offline, code);
    expect(await part.load(wait)).toBe("the code");
    expect(asked).toHaveLength(4);
    expect(part.here).toBe("the code");
  });

  test("then says what to do, and is asked again by the next call", async () => {
    const { part, asked } = partOf(offline, offline, offline, offline, code);
    await expect(part.load(wait)).rejects.toMatchObject({
      name: "NetworkError",
      message: expect.stringContaining("Reload the page"),
      cause: new TypeError("Failed to fetch"),
    });
    expect(asked).toHaveLength(4);
    expect(await part.load(wait)).toBe("the code");
  });

  test("counts as failed when it gives nothing", async () => {
    const { part } = partOf(async () => undefined, code);
    expect(await part.load(wait)).toBe("the code");
  });

  test("does not hold a call for ever", async () => {
    const { part } = partOf(() => new Promise(() => {}));
    await expect(part.load({ ...wait, timeoutMs: 20 })).rejects.toMatchObject({
      name: "NetworkError",
      cause: { name: "TimeoutError" },
    });
  });

  test("goes on for the others when a call gives up", async () => {
    const { part, asked } = partOf(offline, code);
    const visit = new AbortController();
    const [left, stayed] = [part.load({ ...wait, signal: visit.signal }), part.load(wait)];
    visit.abort(new Error("the visitor left"));
    await expect(left).rejects.toThrow("the visitor left");
    expect(await stayed).toBe("the code");
    expect(asked).toHaveLength(2);
    await expect(part.load({ ...wait, signal: visit.signal })).rejects.toThrow("the visitor left");
  });
});
