// The figures of the pages "igdb-kit, fetch and the other clients" and
// "TypeScript", in data/compared.json:
//
//   TWITCH_CLIENT_ID=… TWITCH_CLIENT_SECRET=… bun scripts/compared.ts
//
// Each package comes from npm, at the version of scripts/compared/packages.ts,
// in a folder of its own and without its install scripts. Each code runs as the
// page writes it, in a process that has no key and reads nothing outside that
// folder: a relay on this machine holds the key, and counts what reaches IGDB.
// The tables are then written in the page, and lib/compared.test.ts names what
// the sentences of both pages say otherwise.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";

import { guideFile, guideText } from "../lib/guides.ts";
import { MISTAKES, markOf, PACKAGES, type Package } from "./compared/packages.ts";
import { type Measured, needsOf, type Ran, type Range, written } from "./compared/tables.ts";

const { TWITCH_CLIENT_ID: clientId, TWITCH_CLIENT_SECRET: secret, ...settings } = process.env;
if (!clientId || !secret) throw new Error("Set TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET");
const twitch = await fetch("https://id.twitch.tv/oauth2/token", {
  method: "POST",
  body: new URLSearchParams({ client_id: clientId, client_secret: secret, grant_type: "client_credentials" }),
});
if (!twitch.ok) throw new Error(`Twitch refuses the key: ${twitch.status}`);
const { access_token } = (await twitch.json()) as { access_token: string };
const ask = (at: string, body: string) =>
  fetch(`https://api.igdb.com/v4/${at}`, {
    method: "POST",
    headers: { "Client-ID": clientId, Authorization: `Bearer ${access_token}` },
    body,
  });

/** The status of each answer of IGDB to the code that runs, and how many of them it has counted. */
let seen: number[] = [];
let counted = 0;
const relay = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  async fetch(req) {
    const { pathname } = new URL(req.url);
    if (pathname === "/oauth2/token") return Response.json({ access_token: "relay", expires_in: 5_000_000 });
    if (pathname === "/seen") {
      const since = seen.length - counted;
      counted = seen.length;
      return Response.json(since);
    }
    const [, at] = /^\/v4\/(.+)$/.exec(pathname) ?? [];
    if (!at) return new Response("Not IGDB", { status: 404 });
    // A connection that is cut is no answer of IGDB: the code runs again.
    const res = await ask(at, await req.text()).catch(
      ({ message }) => new Response(message, { status: 502 }),
    );
    seen.push(res.status);
    const kept = ["content-type", "x-count"].flatMap((name) => {
      const value = res.headers.get(name);
      return value ? [[name, value] as [string, string]] : [];
    });
    return new Response(await res.text(), { status: res.status, headers: kept });
  },
});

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
    timeout: 120_000,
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
    // npm takes this machine's own settings, a proxy or a certificate, and not the key.
    if (PACKAGES[way])
      await run(way, ["npm", "install", ...quiet, `${way}@${PACKAGES[way].version}`], { env: settings });
  }),
);

/** Twenty games that everybody knows. */
const known = await ask("games", "fields id; where cover != null; sort total_rating_count desc; limit 20;");
const ids = ((await known.json()) as { id: number }[]).map((game) => game.id);

/** Whether the last run may have sent more than IGDB takes. */
let burst = true;
/** What a code writes to `told`, and how long it took. */
type Told = {
  ms: number;
  seen: number[];
  rows?: number[];
  covers?: number;
  calls?: number[];
};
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
  seen = [];
  counted = 0;
  const hook = path.join(import.meta.dir, "compared/to-relay.ts");
  const node = ["node", "--permission", `--allow-fs-read=${folder(way)}/`, `--allow-fs-read=${hook}`];
  const out = await run(way, [...node, "--import", hook, file], {
    env: {
      PATH: process.env.PATH,
      RELAY: relay.url.origin,
      TWITCH_CLIENT_ID: "relay",
      IGDB_TOKEN: "relay",
      TWITCH_APP_ACCESS_TOKEN: "relay",
      NODE_NO_WARNINGS: "1",
    },
  });
  if (seen.some((status) => status >= 500) && again) {
    console.warn(`${way}: IGDB did not answer, once more`);
    burst = true;
    return tell(way, code, refused, again - 1);
  }
  const wrong = seen.find((status) => status !== 200 && !refused.includes(status));
  if (wrong || !seen.length)
    throw new Error(`${way}: ${wrong ? `IGDB answered ${wrong}` : "nothing reached IGDB"}`);
  burst = seen.length > 2;
  return { ...JSON.parse(out), seen };
}
const middle = (runs: Told[]) =>
  runs.map((told) => told.ms).toSorted((a, b) => a - b)[Math.floor(runs.length / 2)] ?? 0;
const spread = (runs: Told[], count: (told: Told) => number): Range => {
  const all = runs.map(count);
  return [Math.min(...all), Math.max(...all)];
};
const requests = (told: Told) => told.seen.length;

/** The mistakes that TypeScript underlines, by their place, with its words. */
async function underlined(way: string, { open, rows, mistakes }: Package) {
  const first = `${open}\n${rows}\n`.split("\n").length;
  writeFileSync(path.join(folder(way), "mistakes.ts"), [open, rows, ...mistakes].join("\n"));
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

/** The client and what it brings, bundled for Node.js and compressed, in KB. */
async function weigh(way: string, { open }: Package) {
  const file = path.join(folder(way), "weigh.ts");
  writeFileSync(file, `${open}\nexport { igdb };`);
  const { outputs } = await Bun.build({ entrypoints: [file], minify: true, target: "node" });
  return Math.round(gzipSync((await outputs[0]?.text()) ?? "").length / 1_000);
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
async function covers(way: string, code: string) {
  const runs: Told[] = [];
  for (let i = 0; i < TIMES; i++)
    runs.push(await tell(way, `${code}\ntold.covers = games.filter((game) => game.value?.cover).length;`));
  return {
    requests: spread(runs, requests),
    refused: spread(runs, (told) => told.seen.filter((status) => status === 429).length),
    covers: spread(runs, (told) => told.covers ?? 0),
    ms: middle(runs),
  };
}

const needs: Record<string, Record<string, Measured>> = {};
const twenty: Record<string, Awaited<ReturnType<typeof covers>>> = {};
const page = needsOf(await guideText("compared"));
for (const { need, ways } of page) {
  const same = new Set<string>();
  needs[need] = {};
  for (const { name, code } of ways) {
    if (/Promise\.allSettled/.test(code)) needs[need][name] = twenty[name] = await covers(name, code);
    else if (/const genres =|function genres/.test(code)) {
      const calls =
        "await genres(); told.calls = [await seen()]; await genres(); told.calls.push(await seen());";
      const { calls: apart = [] } = await tell(name, `${code}\n${calls}`);
      const { seen: both } = await tell(name, `${code}\nawait Promise.all([genres(), genres()]);`);
      needs[need][name] = { calls: [apart[0] ?? 0, apart[1] ?? 0, both.length] };
    } else {
      const runs: Told[] = [];
      for (let i = 0; i < 5; i++)
        runs.push(await tell(name, `${code}\ntold.rows = games.map((game) => game.id);`));
      for (const { rows } of runs) same.add(JSON.stringify(rows));
      needs[need][name] = { requests: spread(runs, requests), ms: middle(runs) };
    }
  }
  if (same.size > 1)
    throw new Error(`${need}: the codes do not give the same games. ${[...same].join("\n")}`);
}
for (const [name, { cover }] of Object.entries(PACKAGES))
  if (cover)
    twenty[name] = await covers(name, `${cover}\nconst games = await Promise.allSettled(ids.map(cover));`);

// Those that send their twenty requests at once differ by what IGDB refused
// that time, not by their code: one range says it for all of them.
const atOnce = Object.values(twenty).filter((ran) => ran.requests[1] === ids.length && ran.refused[1]);
const whole = (of: "refused" | "covers"): Range => [
  Math.min(...atOnce.map((ran) => ran[of][0])),
  Math.max(...atOnce.map((ran) => ran[of][1])),
];
const [refused, received] = [whole("refused"), whole("covers")];
for (const ran of atOnce) Object.assign(ran, { refused, covers: received });

const record = {
  on: new Date().toISOString().slice(0, 10),
  times: TIMES,
  needs: Object.fromEntries(
    page.map((need) => [need.need, { codes: need.ways.map(({ code }) => code), runs: needs[need.need] }]),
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
          weight: await weigh(way, uses),
          ...twenty[way],
        };
        return [way, ran] as const;
      }),
    ),
  ),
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
