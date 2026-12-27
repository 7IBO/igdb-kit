// The figures of the pages "igdb-kit, fetch and the other clients" and
// "TypeScript", in data/compared.json:
//
//   TWITCH_CLIENT_ID=… TWITCH_CLIENT_SECRET=… bun scripts/compared.ts
//
// Each package comes from npm, at the version of scripts/compared/packages.ts,
// in a folder of its own and without its install scripts; igdb-kit from KIT,
// the package of a version that npm does not have yet, when it is set. Each
// code runs as the page writes it, in a process that has no key and reads
// nothing outside that folder: a relay on this machine holds the key, and
// counts what reaches IGDB. The tables are then written in the page, and
// lib/compared.test.ts names what the sentences of both pages say otherwise.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";

import { guideFile, guideText } from "../lib/guides.ts";
import { MISTAKES, markOf, PACKAGES, type Package } from "./compared/packages.ts";
import {
  idsOf,
  type Measured,
  needsOf,
  type Ran,
  type Range,
  type Share,
  written,
} from "./compared/tables.ts";
import { APART, DRAWN, GAMES, OWN, plainly, stepsOf, TYPED } from "./compared/typed.ts";
import { HOOK, kitFrom, openRelay, settings } from "./relay.ts";

const relay = await openRelay();
const { ask } = relay;

const at = mkdtempSync(path.join(tmpdir(), "compared-"));
process.on("exit", () => rmSync(at, { recursive: true, force: true }));
process.on("SIGINT", () => process.exit(130));
const folder = (way: string) => path.join(at, way.replace(/\W+/g, "-").replace(/^-/, ""));
type Running = {
  env?: Record<string, string | undefined>;
  /** What it may end on: TypeScript ends on 2 when it has something to say. */
  ends?: number[];
};
/** What a command prints in the folder of a package. It knows nothing of this process but what it is given. */
async function run(way: string, command: string[], { env, ends = [0] }: Running = {}) {
  const child = Bun.spawn(command, {
    cwd: folder(way),
    env: env ?? { PATH: process.env.PATH },
    stderr: "pipe",
    // The searches of one way take over a minute, more when IGDB is slow.
    timeout: 600_000,
  });
  const [out, wrong, end] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (!ends.includes(end)) throw new Error(`${way}: ${command[0]} ended on ${end}. ${wrong.slice(0, 2_000)}`);
  if (wrong) console.warn(way, wrong.slice(0, 2_000));
  return out;
}
await Promise.all(
  ["fetch", ...Object.keys(PACKAGES)].map(async (way) => {
    mkdirSync(folder(way));
    writeFileSync(path.join(folder(way), "package.json"), '{ "private": true, "type": "module" }');
    const quiet = ["--ignore-scripts", "--no-audit", "--no-fund", "--loglevel=error"];
    const { version } = PACKAGES[way] ?? {};
    if (!version) return;
    const npm = `${way}@${version}`;
    // npm takes this machine's own settings, a proxy or a certificate, and not the key.
    const from = way === "igdb-kit" ? kitFrom(npm) : npm;
    await run(way, ["npm", "install", ...quiet, from], { env: settings });
    const manifest = path.join(folder(way), "node_modules", way, "package.json");
    const { version: got } = JSON.parse(readFileSync(manifest, "utf8")) as { version: string };
    if (got !== version)
      throw new Error(`${from} is ${way} ${got}: scripts/compared/packages.ts says ${version}`);
  }),
);

/** Twenty games that everybody knows, and the picture of each one's cover. */
const known = await ask(
  "games",
  "fields cover.image_id; where cover != null; sort total_rating_count desc; limit 20;",
);
const twenty = (await known.json()) as { id: number; cover: { image_id: string } }[];
const ids = twenty.map((game) => game.id);
/** What a search box is asked when someone looks for each of them. */
const typed = ids.map((id) => {
  const text = TYPED[id];
  if (!text)
    throw new Error(`scripts/compared/typed.ts does not say what people type to find the game ${id}`);
  return { id, text, steps: stepsOf(text) };
});
/** The names of the hundred best known, each typed whole. */
const best = await ask("games", `fields name; where ${GAMES}; sort total_rating_count desc; limit 100;`);
const hundred = ((await best.json()) as { name: string }[]).map(({ name }) => name);
const texts = [
  ...new Set([...typed.flatMap(({ steps }) => steps), ...stepsOf(DRAWN), ...hundred.map(plainly)]),
];

/** Whether the last run may have sent more than IGDB takes. */
let burst = true;
/** What a code writes to `told`, and how long it took. */
type Told = {
  ms: number;
  /** The status of each of IGDB's answers, and how long IGDB took to give them. */
  seen: number[];
  waited: number;
  rows?: number[];
  /** Whether each of the twenty came. */
  covers?: boolean[];
  calls?: number[];
  /** What a search box lists for each of the texts, and how long each took. */
  lists?: Listed[][];
  took?: number[];
};
type Listed = { id: number; name?: string; cover?: string };
/** `refused` are the answers that a figure counts: any other one stops the script, or it would count as a cover less. */
async function tell(way: string, code: string, refused = [429], again = 3): Promise<Told> {
  // After three seconds of rest IGDB takes as many requests at once as after ten.
  await Bun.sleep(burst ? 3_000 : 500);
  const file = path.join(folder(way), "run.mts");
  writeFileSync(
    file,
    `${PACKAGES[way]?.open ?? ""}
const seen = async () => (await fetch(process.env.RELAY + "/seen")).json();
const ids = ${JSON.stringify(ids)};
const told = {};
const start = performance.now();
${code}
told.ms ??= Math.round(performance.now() - start);
console.log(JSON.stringify(told));
process.exit();`,
  );
  relay.reset();
  const node = ["node", "--permission", `--allow-fs-read=${folder(way)}/`, `--allow-fs-read=${HOOK}`];
  const env = {
    PATH: process.env.PATH,
    RELAY: relay.origin,
    TWITCH_CLIENT_ID: "relay",
    IGDB_TOKEN: "relay",
    TWITCH_APP_ACCESS_TOKEN: "relay",
    NODE_NO_WARNINGS: "1",
  };
  // A code may stop on an IGDB that does not answer: it runs again all the same.
  const [out] = await Promise.allSettled([run(way, [...node, "--import", HOOK, file], { env })]);
  const { seen, waited } = relay;
  if (seen.some((status) => status >= 500) && again) {
    console.warn(`${way}: IGDB did not answer, once more`);
    burst = true;
    return tell(way, code, refused, again - 1);
  }
  if (out.status === "rejected") throw out.reason;
  const wrong = seen.find((status) => status !== 200 && !refused.includes(status));
  if (wrong || !seen.length)
    throw new Error(`${way}: ${wrong ? `IGDB answered ${wrong}` : "nothing reached IGDB"}`);
  burst = seen.length > 2;
  return { ...JSON.parse(out.value), seen, waited };
}
const middle = (all: number[]) => all.toSorted((a, b) => a - b)[Math.floor(all.length / 2)] ?? 0;
const spread = (runs: Told[], count: (told: Told) => number): Range => {
  const all = runs.map(count);
  return [Math.min(...all), Math.max(...all)];
};
const requests = (told: Told) => told.seen.length;

/** The mistakes that TypeScript underlines, by their place, with its words. */
async function underlined(way: string, { open, rows, several = "", mistakes }: Package) {
  const right = [open, rows, `${several};`].join("\n");
  const first = right.split("\n").length + 1;
  writeFileSync(path.join(folder(way), "mistakes.ts"), [right, ...mistakes].join("\n"));
  const compilerOptions = {
    strict: true,
    noEmit: true,
    module: "nodenext",
    target: "es2024",
    types: [],
    skipLibCheck: true,
  };
  writeFileSync(
    path.join(folder(way), "tsconfig.json"),
    JSON.stringify({ compilerOptions, files: ["mistakes.ts"] }),
  );
  const tsc = path.join(import.meta.dir, "../node_modules/typescript/bin/tsc");
  const said = (await run(way, ["node", tsc, "-p", "."], { ends: [0, 1, 2] })).matchAll(
    /^mistakes\.ts\((\d+),\d+\): error \w+: (.*)$/gm,
  );
  const found = new Map<number, string>();
  for (const [all, line, text = ""] of said) {
    if (Number(line) < first) throw new Error(`${way}: ${all}`);
    if (!found.has(Number(line) - first)) found.set(Number(line) - first, text);
  }
  return found;
}
const types = await Promise.all(
  Object.entries(PACKAGES).map(async ([way, uses]) => [way, await underlined(way, uses)] as const),
);
const editor = types[0]?.[1];

/**
 * What a code brings of its package, and of those that come with it, bundled and compressed, in KB:
 * the files that load at once, not those that wait for their first use.
 */
async function weigh(way: string, code: string, target: "node" | "browser" = "node") {
  const file = path.join(folder(way), "weigh.ts");
  writeFileSync(file, code);
  const { outputs } = await Bun.build({ entrypoints: [file], minify: true, splitting: true, target });
  const written = new Map(outputs.map((output) => [path.basename(output.path), output]));
  const first = new Map<string, number>();
  const load = async (name: string) => {
    const text = await written.get(name)?.text();
    if (text === undefined || first.has(name)) return;
    first.set(name, gzipSync(text).length);
    for (const { path: to, kind } of new Bun.Transpiler({ loader: "js" }).scanImports(text))
      if (kind === "import-statement") await load(path.basename(to));
  };
  for (const { kind, path: at } of outputs) if (kind === "entry-point") await load(path.basename(at));
  return Math.round([...first.values()].reduce((sum, size) => sum + size, 0) / 100) / 10;
}

/** What a package says of its mistakes when they run all the same, as in JavaScript, and the requests they send. */
type Stopped = { says: string | null; requests: number; why?: string };
async function stopped(way: string) {
  const { rows, mistakes } = PACKAGES[way] as Package;
  const told = await tell(
    way,
    `${rows}
await seen();
told.stopped = [];
for (const wrong of [${mistakes.map((code) => `async () => { ${code} }`)}]) {
  const error = await wrong().then(() => null, (error) => error);
  const why = error?.response?.data?.[0]?.cause;
  told.stopped.push({ says: error && error.message, requests: await seen(), why });
}`,
    [400, 403, 404, 429],
  );
  return (told as unknown as { stopped: Stopped[] }).stopped;
}
const kit = await stopped("igdb-kit");
const [misspelled] = await stopped("igdb-api-node");

const thirteen = [];
const answer = async (to: string, body: string) => {
  await Bun.sleep(300);
  const res = await ask(to, body);
  const text = await res.text();
  const said = res.headers.get("content-type")?.includes("json") ? JSON.stringify(JSON.parse(text)) : text;
  return `${res.status} ${said.trim().slice(0, 160)}`;
};
for (const [i, { what, path: to, body, meant }] of MISTAKES.entries())
  thirteen.push({
    what,
    editor: editor?.get(i) ?? null,
    ...kit[i],
    igdb: await answer(to, body),
    ...(meant ? { meant: await answer(to, meant) } : {}),
  });

/** IGDB does not refuse the same number each time: several runs, and the least and the most of them. */
const TIMES = 3;
const came = ({ covers = [] }: Told) => covers.filter(Boolean).length;
async function covers(way: string, code: string) {
  const runs: Told[] = [];
  for (let i = 0; i < TIMES; i++)
    runs.push(await tell(way, `${code}\ntold.covers = games.map((game) => !!game.value?.cover);`));
  const drawn = runs.toSorted((a, b) => came(a) - came(b))[Math.floor(TIMES / 2)]?.covers ?? [];
  return {
    requests: spread(runs, requests),
    refused: spread(runs, (told) => told.seen.filter((status) => status === 429).length),
    covers: spread(runs, came),
    ms: middle(runs.map((told) => told.ms)),
    missing: twenty.flatMap(({ cover }, i) => (drawn[i] ? [] : [cover.image_id])),
  };
}

/** Where a search box puts the games that people look for: `lists` is what this way gives for each of the texts. */
function placed(way: string, lists: Listed[][]): Pick<Measured, "short" | "whole" | "listed" | "drawn"> {
  const given = (text: string) => lists[texts.indexOf(text)] ?? [];
  const first = (names: string[], right: (top: Listed, i: number) => boolean): Share => {
    const missed = names.filter((name, i) => {
      const [top] = given(plainly(name));
      if (top && right(top, i)) return false;
      console.warn(`${way}: “${name}” gives ${top?.name ?? "nothing"} first`);
      return true;
    });
    return [names.length - missed.length, names.length];
  };
  const steps = typed.flatMap(({ id, steps }) =>
    steps.map((text) => given(text).some((game) => game.id === id)),
  );
  return {
    short: first(
      typed.map(({ text }) => text),
      (top, i) => top.id === ids[i],
    ),
    // Two games can have one name, such as a remake and its first version.
    whole: first(hundred, (top, i) => plainly(top.name ?? "") === plainly(hundred[i] ?? "")),
    listed: [steps.filter(Boolean).length, steps.length],
    drawn: stepsOf(DRAWN).map((text) => {
      const [{ name, cover } = {} as Listed] = given(text);
      return { typed: text, name, cover };
    }),
  };
}
/** IGDB takes four requests a second: one text at a time, and no faster. */
const PACE = 260;
async function searches(way: string, code: string): Promise<Measured> {
  const {
    lists = [],
    calls = [],
    took = [],
  } = await tell(
    way,
    `${code}
told.lists = [];
told.calls = [];
told.took = [];
for (const text of ${JSON.stringify([...texts, ...APART])}) {
  const at = performance.now();
  const listed = search(text).finally(() => told.took.push(performance.now() - at));
  const [rows] = await Promise.all([listed, new Promise((done) => setTimeout(done, ${PACE}))]);
  told.lists.push(rows.map(({ id, name, ...row }) => ({ id, name, cover: (row.game ?? row).cover?.image_id })));
  told.calls.push(await seen());
}`,
    [],
  );
  const usual = calls.slice(0, texts.length);
  return {
    requests: [Math.min(...usual), Math.max(...usual)],
    ...placed(way, lists),
    ms: Math.round(middle(took.slice(0, texts.length))),
    apart: Object.fromEntries(
      APART.map((text, i) => {
        const [requests = 0, listed = []] = [calls[texts.length + i], lists[texts.length + i]];
        return [text, { requests, names: listed.map(({ name = "" }) => name) }];
      }),
    ),
  };
}
const needs: Record<string, Record<string, Measured>> = {};
const received: Record<string, Awaited<ReturnType<typeof covers>>> = {};
const page = needsOf(await guideText("compared"));
for (const { need, ways } of page) {
  const same = new Set<string>();
  needs[need] = {};
  for (const { name, code } of ways) {
    if (/Promise\.allSettled/.test(code)) needs[need][name] = received[name] = await covers(name, code);
    else if (/const genres =|function genres/.test(code)) {
      const calls =
        "await genres(); told.calls = [await seen()]; await genres(); told.calls.push(await seen());";
      const { calls: apart = [] } = await tell(name, `${code}\n${calls}`);
      const { seen: both } = await tell(name, `${code}\nawait Promise.all([genres(), genres()]);`);
      needs[need][name] = { calls: [apart[0] ?? 0, apart[1] ?? 0, both.length] };
    } else if (/const search =|function search/.test(code)) {
      needs[need][name] = await searches(name, code);
      if (name === ways.at(-1)?.name) needs[need][OWN.name] = await searches("fetch", OWN.code);
    } else {
      const runs: Told[] = [];
      for (let i = 0; i < 5; i++)
        runs.push(await tell(name, `${code}\ntold.rows = games.map((game) => game.id);`));
      for (const { rows } of runs) same.add(JSON.stringify(rows));
      // IGDB answers one same query in 140 or 230 ms, whoever asks: the rest is the code's.
      const adds = Math.round(middle(runs.map(({ ms, waited }) => ms - waited)));
      needs[need][name] = { requests: spread(runs, requests), adds, ids: idsOf(code) };
    }
  }
  if (same.size > 1)
    throw new Error(`${need}: the codes do not give the same games. ${[...same].join("\n")}`);
}
for (const [name, { cover }] of Object.entries(PACKAGES))
  if (cover)
    received[name] = await covers(name, `${cover}\nconst games = await Promise.allSettled(ids.map(cover));`);

// Those that send their twenty requests at once differ by what IGDB refused
// that time, not by their code: one range says it for all of them.
const atOnce = Object.values(received).filter((ran) => ran.requests[1] === ids.length && ran.refused[1]);
const whole = (of: "refused" | "covers"): Range => [
  Math.min(...atOnce.map((ran) => ran[of][0])),
  Math.max(...atOnce.map((ran) => ran[of][1])),
];
const share = { refused: whole("refused"), covers: whole("covers") };
for (const ran of atOnce) Object.assign(ran, share);

const record = {
  on: new Date().toISOString().slice(0, 10),
  times: TIMES,
  /** The covers of the twenty games, by the ids of their pictures. */
  twenty: twenty.map(({ cover }) => cover.image_id),
  typed: typed.map(({ text }) => text),
  needs: Object.fromEntries(
    page.map(({ need, ways }) => {
      const runs = needs[need] ?? {};
      const codes = Object.keys(runs).map((name) => ways.find((way) => way.name === name)?.code ?? OWN.code);
      return [need, { codes, runs }];
    }),
  ),
  packages: Object.fromEntries(
    await Promise.all(
      types.map(async ([way, found]) => {
        const uses = PACKAGES[way] as Package;
        const { version } = uses;
        const npm = (await (await fetch(`https://registry.npmjs.org/${way}`)).json()) as {
          "dist-tags": { latest: string };
          time: Record<string, string>;
        };
        if (npm["dist-tags"].latest !== version) console.warn(`${way}: npm has ${npm["dist-tags"].latest}`);
        const ran = {
          mark: markOf(uses),
          version,
          released: npm.time[version]?.slice(0, 10),
          underlined: [...found.keys()].toSorted((a, b) => a - b),
          weight: Math.round(await weigh(way, `${uses.open}\nexport { igdb };`)),
          ...received[way],
          missing: undefined,
        };
        return [way, ran] as const;
      }),
    ),
  ),
  loads: {
    client: await weigh("igdb-kit", 'export { createIGDB } from "igdb-kit";', "browser"),
    browser: await weigh("igdb-kit", 'export { createIGDB } from "igdb-kit/browser";', "browser"),
    imageUrl: await weigh("igdb-kit", 'export { imageUrl } from "igdb-kit";', "browser"),
    game: await weigh("igdb-kit", 'export * from "igdb-kit/game";', "browser"),
  },
  mistakes: markOf(MISTAKES),
  thirteen,
  /** What igdb-api-node says of the first. */
  misspelled,
};
await Bun.write(new URL("../data/compared.json", import.meta.url), `${JSON.stringify(record, null, 2)}\n`);
for (const slug of ["compared", "typescript"])
  await Bun.write(guideFile(slug), written(await guideText(slug), record as unknown as Ran));
console.log("The tables are written. `bun test lib/compared.test.ts` says what the sentences must change.");
process.exit();
