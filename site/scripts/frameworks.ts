// The apps of the page "Frameworks", made from its own codes and run:
//
//   TWITCH_CLIENT_ID=… TWITCH_CLIENT_SECRET=… bun scripts/frameworks.ts [names]
//
// Each app, or those named, goes in a folder of its own, with the latest
// version of its framework and none of its install scripts. Its types are
// checked, then a browser opens it: in development, with a key in `.env`, then
// once built, with the one of the host. Neither is a key of Twitch: a relay on
// this machine holds the true one, which a package made to look for it in the
// programs of this user would still find. The versions and the day go in
// data/frameworks.json and in the page. lib/frameworks.test.ts says when an
// app is to be run again.
import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "playwright";

import { guideFile, guideText } from "../lib/guides.ts";
import { APPS, type App, filesOf, keyed, markOfApp, type Ran, written } from "./frameworks/apps.ts";
import { HOOK, openRelay, settings } from "./relay.ts";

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
const md = await guideText("frameworks");
const names = process.argv.slice(2);
const unknown = names.find((name) => !APPS[name]);
if (unknown) throw new Error(`No app is named ${unknown}: ${Object.keys(APPS).join(", ")}`);

const relay = await openRelay();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const at = mkdtempSync(path.join(tmpdir(), "frameworks-"));
/** The app that is open: its shell, its server and what the server started are one group. */
let opened: ChildProcess | undefined;
function close() {
  try {
    if (opened?.pid) process.kill(-opened.pid, "SIGKILL");
  } catch {
    // It had stopped by itself.
  }
  opened = undefined;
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
  NUXT_TELEMETRY_DISABLED: "1",
  ASTRO_TELEMETRY_DISABLED: "1",
  WRANGLER_SEND_METRICS: "false",
  NODE_NO_WARNINGS: "1",
  NODE_OPTIONS: `--import ${HOOK}`,
  RELAY: relay.origin,
});

/** Runs a command to its end, and refuses one that fails. */
async function run(dir: string, command: string, env: Env) {
  const child = Bun.spawn(["sh", "-c", command], { cwd: dir, env, stderr: "pipe", timeout: 300_000 });
  const said = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text()]);
  if (await child.exited) throw new Error(`${command} failed\n${said.join("").slice(-3_000)}`);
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

/** Starts an app, visits it, then stops all that it started. `key` is the one it is to ask with. */
async function visit(
  { inBrowser }: App,
  dir: string,
  command: string,
  env: Env,
  key: typeof HERE,
  port = PORT,
) {
  const site = `http://localhost:${port}`;
  const to = (slug: string) => `${site}/games/${slug}`;
  const up = () =>
    fetch(site, { signal: AbortSignal.timeout(2_000) }).then(
      // Nuxt answers 503 while it gets ready.
      ({ status }) => status !== 503,
      () => false,
    );
  if (await up()) throw new Error(`Something else answers at ${site}`);
  const own = { ...known(dir), ...env } as NodeJS.ProcessEnv;
  const child = spawn("sh", ["-c", command], { cwd: dir, env: own, detached: true });
  opened = child;
  let said = "";
  for (const from of [child.stdout, child.stderr])
    from.on("data", (text) => {
      said += text;
    });
  try {
    const until = Date.now() + 60_000;
    while (!(await up())) {
      if (child.exitCode !== null || Date.now() > until) throw new Error("It does not start");
      await Bun.sleep(200);
    }
    relay.reset();
    const game = await open(to(GAME.slug));
    await game.page.getByText(GAME.name).first().waitFor();
    const cover = game.json
      ? game.page.getByText("/t_cover_big/")
      : game.page.locator('[src*="/t_cover_big/"]');
    await cover.first().waitFor({ state: "attached" });
    // Its scripts have run, and said what is wrong.
    await game.page.waitForLoadState("networkidle");
    if (game.wrong.length) throw new Error(`In the console: ${game.wrong.join("\n")}`);
    const keys = `${[...relay.ids]} ${[...relay.secrets]}`;
    if (keys !== `${key.id} ${key.secret}`)
      throw new Error(`Its key is ${keys}, not ${key.id} ${key.secret}`);

    // Without a game, a page made on the server is read by its status, and one made in the browser by its text.
    const status = async (slug: string) => (await fetch(to(slug))).status;
    const says = async (slug: string, text: string) => (await open(to(slug))).page.getByText(text).waitFor();
    const none = "no-such-game-at-all";
    if (inBrowser) await says(none, inBrowser.none);
    else if ((await status(none)) !== 404) throw new Error("No 404 for a game that does not exist");

    // The file keeps its answer for the next visitor.
    const before = relay.seen.length;
    await (await open(to(GAME.slug))).page.getByText(GAME.name).first().waitFor();
    if (relay.seen.length > before) throw new Error("It asks IGDB again for the same game");

    const read = async (slug: string) => {
      if (inBrowser) return (await open(to(slug))).page.locator("h1").textContent();
      const res = await fetch(to(slug));
      if (!res.ok) throw new Error(`Ten at once: ${res.status} for ${slug}`);
      return res.text();
    };
    const together = new Set(await Promise.all(TEN.map(read)));
    if (together.size < TEN.length) throw new Error(`Ten at once: ${together.size} answers`);
    // Ten clients of a Worker may go over IGDB's four a second: igdb-kit asks again.
    const wrong = relay.seen.find((status) => ![200, 429].includes(status));
    if (wrong) throw new Error(`IGDB answered ${wrong}`);

    // An IGDB that fails is no game that does not exist.
    relay.refuses = true;
    const other = "not-asked-yet";
    if (inBrowser) await says(other, inBrowser.failed);
    else if ([200, 404].includes(await status(other)))
      throw new Error("A failure of IGDB is not told as one");
  } catch (error) {
    throw new Error(`${command}: ${error}\n${said.slice(-3_000)}`);
  } finally {
    close();
    for (const context of browser.contexts()) await context.close();
    while (await up()) await Bun.sleep(50);
  }
}

for (const [name, app] of Object.entries(APPS)) {
  if (names.length && !names.includes(name)) continue;
  const dir = path.join(at, name);
  const { ".env": env = "", ...files } = filesOf(md, app);
  const whole = {
    "package.json": '{ "private": true, "type": "module" }',
    ".env": keyed(env, HERE.id, HERE.secret),
    ...app.starter,
    ...files,
  };
  for (const [file, text] of Object.entries(whole)) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), text);
  }
  const quiet = "--ignore-scripts --no-audit --no-fund --loglevel=error";
  await run(dir, `npm install ${quiet} igdb-kit ${app.packages.join(" ")}`, settings);
  await run(dir, app.types, known(dir));
  await visit(app, dir, app.dev, {}, HERE, app.inBrowser?.port);
  if (app.build) {
    const [command, folder] = app.build;
    await run(dir, command, known(dir));
    const built = [
      ...new Bun.Glob("**/*").scanSync({ cwd: path.join(dir, folder), dot: true, absolute: true }),
    ];
    const leak = built.find((file) => readFileSync(file, "latin1").includes(HERE.secret));
    if (leak || !built.length)
      throw new Error(`${name}: ${leak ? `${leak} holds the secret` : "nothing is built"}`);
  }
  rmSync(path.join(dir, ".env"));
  const lines = keyed(env, HOST.id, HOST.secret).trim().split("\n");
  await visit(app, dir, app.start, Object.fromEntries(lines.map((line) => line.split("="))), HOST);

  const version = (of = "") =>
    JSON.parse(readFileSync(path.join(dir, "node_modules", of, "package.json"), "utf8")).version;
  const ran = {
    on: new Date().toISOString().slice(0, 10),
    version: version(app.packages[0]),
    kit: version("igdb-kit"),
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
