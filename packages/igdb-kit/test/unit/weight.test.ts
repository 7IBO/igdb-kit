import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { type createIGDB, LocalLimiter, PopularityType } from "../../src";
import { mockFetch } from "./helpers";

const SRC = path.join(import.meta.dir, "../../src");

/**
 * What igdb-kit adds to a page before its first query, once compressed. Past it, a method that sends
 * several requests can load its code when it is called: `later()` in src/query/task.ts.
 */
const FIRST_LOAD = 31_000;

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

/** igdb-kit as the bundler of a site writes it: the files a page starts with, and the later ones. */
async function bundle(name: string) {
  const { outputs } = await Bun.build({
    entrypoints: ["/page.ts"],
    files: { "/page.ts": `export { createIGDB } from ${JSON.stringify(path.join(SRC, "index.ts"))};` },
    outdir: path.join(folder, name),
    splitting: true,
    minify: true,
    target: "browser",
  });
  const page = outputs.find((file) => file.kind === "entry-point")?.path ?? "";
  return { page, ...(await filesOf(page, (from, to) => path.join(path.dirname(from), to))) };
}

describe("What a page downloads", () => {
  test("it starts with little of igdb-kit", async () => {
    const { first } = await bundle("weight");
    const code = await Promise.all(first.map((file) => Bun.file(file).text()));
    expect(gzipSync(code.join("\n")).length).toBeLessThan(FIRST_LOAD);
  });

  test("the code loaded by a method is not in the first files too", async () => {
    const { first, later } = await filesOf(path.join(SRC, "index.ts"), (from, to) => {
      const file = path.join(path.dirname(from), to);
      return [`${file}.ts`, path.join(file, "index.ts")].find(existsSync);
    });
    expect(later).not.toEqual([]);
    expect(later.filter((file) => first.includes(file))).toEqual([]);
  });
});

describe("The code of a method, loaded at its first call", () => {
  /** A client that has loaded nothing more than its first files; `prepare` changes the later ones. */
  async function newPage(name: string, prepare: (file: string) => Promise<unknown>) {
    const { page, later } = await bundle(name);
    await Promise.all(later.map(prepare));
    const kit: { createIGDB: typeof createIGDB } = await import(page);
    const { fetch, calls } = mockFetch(() => Response.json([]));
    const limiter = new LocalLimiter({ requestsPerSecond: 1000, maxConcurrent: 1000 });
    const igdb = kit.createIGDB({ proxyUrl: "https://app.test/igdb", fetch, limiter, batchWindowMs: 100 });
    return { igdb, calls };
  }
  let arrives: () => void;
  beforeEach(() => {
    const { promise, resolve } = Promise.withResolvers<void>();
    Reflect.set(globalThis, "onItsWay", promise);
    arrives = resolve;
  });
  afterEach(() => arrives()); // after a failed test too: the process would wait for it
  /** Makes a file wait for `arrives()`, as one still on its way. */
  const onItsWay = async (file: string) =>
    Bun.write(file, `await globalThis.onItsWay;\n${await Bun.file(file).text()}`);

  test("when it comes soon, its requests leave with the queries of the same moment", async () => {
    const { igdb, calls } = await newPage("together", onItsWay);
    const both = Promise.all([igdb.games.popular(PopularityType.IGDBPlaying), igdb.genres.limit(3)]);
    setTimeout(arrives, 150); // after the batch would have left without it
    await both;
    expect(calls.map((call) => call.url)).toEqual(["https://app.test/igdb/multiquery"]);
  });

  test("a call given up does not wait for it", async () => {
    const { igdb, calls } = await newPage("aborted", onItsWay);
    const visit = new AbortController();
    const removed = igdb.games.removed([1]).execute({ signal: visit.signal });
    visit.abort(new Error("the visitor left"));
    await expect(removed).rejects.toThrow("the visitor left");
    arrives();
    await Bun.sleep(50);
    expect(calls).toEqual([]);
  });

  test("when it cannot be loaded, the error says so and the other methods work", async () => {
    const { igdb } = await newPage("lost", (file) => rm(file));
    const removed = igdb.games.removed([1]).execute();
    await expect(removed).rejects.toMatchObject({
      name: "NetworkError",
      message: expect.stringContaining("could not load the code of this method"),
    });
    expect(await igdb.games.limit(1)).toEqual([]);
  });
});
