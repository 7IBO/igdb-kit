// The apps of the page "Frameworks" and the one of the guide "Next.js", made
// from the codes that a reader copies, and run:
//
//   TWITCH_CLIENT_ID=… TWITCH_CLIENT_SECRET=… bun scripts/frameworks.ts [names]
//
// Each app, or those named, goes in a folder of its own, with the latest
// version of its framework and none of its install scripts. Its types are
// checked, then a browser opens it: in development, with a key where the reader
// keeps it, then once built, with the one of the host. Neither is a key of
// Twitch: a relay on this machine holds the true one, which a package made to
// look for it in the programs of this user would still find. The versions and
// the day go in data/frameworks.json and in the page. lib/frameworks.test.ts
// says when an app is to be run again.
import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "playwright";

import { guideFile, guideText } from "../lib/guides.ts";
import { PACKAGES } from "./compared/packages.ts";
import {
  APPS,
  type App,
  filesOf,
  keyed,
  LATE,
  markOfApp,
  NONE,
  type Ran,
  textOf,
  written,
} from "./frameworks/apps.ts";
import { HOOK, kitFrom, openRelay, settings } from "./relay.ts";

const GAME = { slug: "the-witcher-3-wild-hunt", name: "The Witcher 3: Wild Hunt" };
/** Ten visitors who come together, each for another game. */
const TEN =
  "hades celeste portal-2 elden-ring hollow-knight stardew-valley terraria undertale cuphead bloodborne".split(
    " ",
  );
/** Where Hono, Express and the server of React listen, as the page writes them, and the others too. */
const PORT = 3000;
/** The two keys, of the reader's computer and of the host. Nothing that goes online may hold the first secret. */
const HERE = { id: "dotenv", secret: "the-secret-of-dotenv" };
const HOST = { id: "host", secret: "the-secret-of-the-host" };

const RECORD = new URL("../data/frameworks.json", import.meta.url);
const recorded = (): Promise<Record<string, Ran>> =>
  Bun.file(RECORD)
    .json()
    .catch(() => ({}));
const names = process.argv.slice(2);
const unknown = names.find((name) => !APPS[name]);
if (unknown) throw new Error(`No app is named ${unknown}: ${Object.keys(APPS).join(", ")}`);

const relay = await openRelay();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const at = mkdtempSync(path.join(tmpdir(), "frameworks-"));
/** The command that runs: its shell and all that it started are one group. */
let running: ChildProcess | undefined;
function close() {
  try {
    if (running?.pid) process.kill(-running.pid, "SIGKILL");
  } catch {
    // It had stopped by itself.
  }
  running = undefined;
}
process.on("exit", () => {
  close();
  rmSync(at, { recursive: true, force: true });
});
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => process.exit(130));

type Env = Partial<NodeJS.ProcessEnv>;
/** What the commands of an app know of this machine: where programs are, and the relay. */
const known = (dir: string): Env => ({
  PATH: `${dir}/node_modules/.bin:${process.env.PATH}`,
  HOME: at,
  TMPDIR: at,
  PORT: `${PORT}`,
  CI: "1",
  NEXT_TELEMETRY_DISABLED: "1",
  NUXT_TELEMETRY_DISABLED: "1",
  ASTRO_TELEMETRY_DISABLED: "1",
  WRANGLER_SEND_METRICS: "false",
  NODE_NO_WARNINGS: "1",
  NODE_OPTIONS: `--import ${HOOK}`,
  RELAY: relay.origin,
});

/** Starts a command, and gives the end of what it says. */
function start(dir: string, command: string, env: Env) {
  const child = spawn("sh", ["-c", command], { cwd: dir, env: env as NodeJS.ProcessEnv, detached: true });
  running = child;
  let said = "";
  for (const from of [child.stdout, child.stderr])
    from.on("data", (text) => {
      said = `${said}${text}`.slice(-3_000);
    });
  return { child, said: () => said };
}
/** Runs a command to its end, and refuses one that fails. */
async function run(dir: string, command: string, env: Env) {
  const { child, said } = start(dir, command, env);
  await Promise.race([once(child, "close"), Bun.sleep(300_000)]);
  close();
  if (child.exitCode !== 0) throw new Error(`${command} failed\n${said()}`);
}

/** Opens an address as a visitor does, and gives its page, with what goes wrong in it. */
async function open(url: string) {
  const page = await browser.newPage();
  const wrong: string[] = [];
  page.on("pageerror", ({ message }) => wrong.push(message));
  page.on("console", (said) => {
    // An answer that is an error is read by its status.
    if (said.type() === "error" && !said.text().startsWith("Failed to load")) wrong.push(said.text());
  });
  const res = await page.goto(url);
  return { page, wrong, json: /json/.test(res?.headers()["content-type"] ?? "") };
}

/** The slug that IGDB gives to a game of `TEN`, from its name. */
const slugOf = (name?: string | null) => name?.toLowerCase().replaceAll(" ", "-");

/** Starts an app, visits it, then stops all that it started. `key` is the one it is to ask with. */
async function visit(app: App, dir: string, command: string, env: Env, key: typeof HERE, port = PORT) {
  const { home, says, waits, links, keeps } = app;
  const site = `http://localhost:${port}`;
  const to = (slug: string) => `${site}/games/${slug}`;
  const up = () =>
    fetch(site, { signal: AbortSignal.timeout(2_000) }).then(
      // Nuxt answers 503 while it gets ready.
      ({ status }) => status !== 503,
      () => false,
    );
  if (await up()) throw new Error(`Something else answers at ${site}`);
  // Before the first visit, which is the one of `up()`: a home that asks IGDB takes its token there.
  relay.reset();
  const { child, said } = start(dir, command, { ...known(dir), ...env });
  try {
    const until = Date.now() + 60_000;
    while (!(await up())) {
      if (child.exitCode !== null || Date.now() > until) throw new Error("It does not start");
      await Bun.sleep(200);
    }
    const game = await open(to(GAME.slug));
    await game.page.getByText(GAME.name).first().waitFor();
    const cover = game.json
      ? game.page.getByText("/t_cover_big/")
      : game.page.locator('[src*="/t_cover_big/"]');
    await cover.first().waitFor({ state: "attached" });
    // Its scripts have run, and said what is wrong.
    await game.page.waitForLoadState("networkidle");
    if (game.wrong.length) throw new Error(`In the console: ${game.wrong.join("\n")}`);
    // The page of the game may come from the build, which asked with the same key.
    if (home) await (await open(site)).page.locator(home).first().waitFor();
    // Not said here: another secret on this machine would be a true one.
    if (`${[...relay.ids]} ${[...relay.secrets]}` !== `${key.id} ${key.secret}`)
      throw new Error(`Its key is not the one of ${key.id}`);

    // Without a game, a page that waits for IGDB is read by its status, and the others by their text.
    const status = async (slug: string) => (await fetch(to(slug))).status;
    const reads = async (slug: string, text: string) =>
      (await open(to(slug))).page.getByText(text).first().waitFor();
    /** From a link, where the browser makes the next page: that page shows the error. */
    const follow = async (slug: string, error: RegExp | string) => {
      if (!links) return;
      const { page } = await open(site + links);
      await page.waitForLoadState("networkidle");
      await page.evaluate(() => Object.assign(window, { same: true }));
      await page.locator(`a[href="/games/${slug}"]`).click();
      await page.getByText(error).first().waitFor();
      if (!(await page.evaluate(() => "same" in window))) throw new Error("The link loads its page anew");
    };
    if (waits && !(await (await fetch(to(NONE))).text()).includes(waits))
      throw new Error("Nothing shows while IGDB is asked");
    if (says) await reads(NONE, says.none);
    else if ((await status(NONE)) !== 404) throw new Error("No 404 for a game that does not exist");
    await follow(NONE, says?.none ?? /404/);

    // The file keeps its answer for the next visitor.
    const before = relay.seen.length;
    await (await open(to(GAME.slug))).page.getByText(GAME.name).first().waitFor();
    if (relay.seen.length > before) throw new Error("It asks IGDB again for the same game");

    const read = async (slug: string) => {
      if (says) return (await open(to(slug))).page.locator("h1").textContent();
      const res = await fetch(to(slug));
      if (!res.ok) throw new Error(`Ten at once: ${res.status} for ${slug}`);
      // Its name alone: a page holds its own address too.
      const text = await res.text();
      return (/<h1.*?>([^<]+)/.exec(text) ?? /"name":"([^"]+)/.exec(text))?.[1];
    };
    const ten = await Promise.all(TEN.map(read));
    const other = TEN.findIndex((slug, i) => slugOf(ten[i]) !== slug);
    if (other >= 0) throw new Error(`Ten at once: ${ten[other]} for ${TEN[other]}`);
    // Ten clients of a Worker may go over IGDB's four a second: igdb-kit asks again.
    const wrong = relay.seen.find((status) => ![200, 429].includes(status));
    if (wrong) throw new Error(`IGDB answered ${wrong}`);
    // The answer alone would stay in the memory of one server. A page is written just after its first visit.
    if (keeps && command === app.start) {
      const kept = async (slug: string) => {
        const { status, headers } = await fetch(to(slug));
        const holds = Object.entries(keeps).every(([name, value]) => headers.get(name)?.includes(value));
        return status === (slug === NONE ? 404 : 200) && holds;
      };
      const until = Date.now() + 5_000;
      while (!(await Promise.all([...TEN, NONE].map(kept))).every(Boolean)) {
        if (Date.now() > until) throw new Error("It does not keep its pages for a day");
        await Bun.sleep(200);
      }
    }

    // An IGDB that fails is no game that does not exist.
    relay.refuses = true;
    if (says) await reads(LATE, says.failed);
    else if ([200, 404].includes(await status(LATE))) throw new Error("A failure of IGDB is not told as one");
    await follow(LATE, says?.failed ?? /403|500|error/i);
  } catch (error) {
    throw new Error(`${command}: ${error}\n${said()}`);
  } finally {
    close();
    for (const context of browser.contexts()) await context.close();
    while (await up()) await Bun.sleep(50);
  }
}

/** The igdb-kit that the docs tell of, the same as in the comparison. */
const kit = PACKAGES["igdb-kit"]?.version;
for (const [name, app] of Object.entries(APPS)) {
  if (names.length && !names.includes(name)) continue;
  const dir = path.join(at, name);
  const md = await textOf(app);
  const files = filesOf(md, app);
  /** Where the reader keeps the key: `.env`, or `.env.local`. */
  const own = Object.keys(files).find((file) => file.startsWith(".env")) ?? ".env";
  const env = files[own] ?? "";
  const whole = {
    "package.json": '{ "private": true, "type": "module" }',
    ...app.starter,
    ...files,
    [own]: keyed(env, HERE.id, HERE.secret),
  };
  for (const [file, text] of Object.entries(whole)) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), text);
  }
  const quiet = "--ignore-scripts --no-audit --no-fund --loglevel=error";
  const from = kitFrom(`igdb-kit@${kit}`);
  await run(dir, `npm install ${quiet} "${from}" ${app.packages.join(" ")}`, settings);
  const version = (of = "") =>
    JSON.parse(readFileSync(path.join(dir, "node_modules", of, "package.json"), "utf8")).version;
  if (version("igdb-kit") !== kit)
    throw new Error(`${from} is ${version("igdb-kit")}: scripts/compared/packages.ts says ${kit}`);
  await run(dir, app.types, known(dir));
  await visit(app, dir, app.dev, {}, HERE, app.port);
  if (app.build) {
    const [command, folder] = app.build;
    // Next.js asks IGDB for a page at the build too, and the last visit ended on an IGDB that refuses.
    relay.reset();
    await run(dir, command, known(dir));
    const built = [
      ...new Bun.Glob("**/*").scanSync({ cwd: path.join(dir, folder), dot: true, absolute: true }),
    ];
    const leak = built.find((file) => readFileSync(file, "latin1").includes(HERE.secret));
    if (leak || !built.length)
      throw new Error(`${name}: ${leak ? `${leak} holds the secret` : "nothing is built"}`);
  }
  rmSync(path.join(dir, own));
  const lines = keyed(env, HOST.id, HOST.secret).trim().split("\n");
  await visit(app, dir, app.start, Object.fromEntries(lines.map((line) => line.split("="))), HOST);

  const ran = {
    on: new Date().toISOString().slice(0, 10),
    version: version(app.packages[0]),
    kit,
    mark: markOfApp(md, app),
  };
  console.log(name, ran);
  rmSync(dir, { recursive: true });
  // Both files as they are now: they may have changed while the app ran.
  const record = { ...(await recorded()), [name]: ran };
  const all = Object.keys(APPS).flatMap((of) => (record[of] ? [[of, record[of]]] : []));
  await Bun.write(RECORD, `${JSON.stringify(Object.fromEntries(all), null, 2)}\n`);
  await Bun.write(guideFile("frameworks"), written(await guideText("frameworks"), Object.fromEntries(all)));
}
await browser.close();
process.exit();
