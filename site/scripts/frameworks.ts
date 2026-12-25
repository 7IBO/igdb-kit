// The apps of the page "Frameworks", made from its own codes and run:
//
//   TWITCH_CLIENT_ID=… TWITCH_CLIENT_SECRET=… bun scripts/frameworks.ts [names]
//
// Each app, or those named, goes in a folder of its own, with the latest
// version of its framework and none of its install scripts. Its types are
// checked, then a browser opens a game and a name that no game has: in
// development, with a key in `.env`, then once built, with the one of the host.
// Neither is a key of Twitch: a relay on this machine holds the true one. The
// versions and the day go in data/frameworks.json and in the page.
// lib/frameworks.test.ts says when an app is to be run again.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "playwright";

import { guideFile, guideText } from "../lib/guides.ts";
import { APPS, type App, filesOf, markOfApp, type Ran, written } from "./frameworks/apps.ts";
import { HOOK, openRelay, settings } from "./relay.ts";

const GAME = { slug: "the-witcher-3-wild-hunt", name: "The Witcher 3: Wild Hunt" };
/** Ten visitors who come together, each for another game. */
const TEN =
  "hades celeste portal-2 elden-ring hollow-knight stardew-valley terraria undertale cuphead bloodborne".split(
    " ",
  );
/** Where Hono, Express and the server of React listen, as the page writes them, and the others too. */
const PORT = 3000;
/** What nothing that goes online may hold. */
const SECRET = "the-secret-of-dotenv";

const RECORD = new URL("../data/frameworks.json", import.meta.url);
const record: Record<string, Ran> = await Bun.file(RECORD)
  .json()
  .catch(() => ({}));
const md = await guideText("frameworks");
const names = process.argv.slice(2);
const unknown = names.find((name) => !APPS[name]);
if (unknown) throw new Error(`No app is named ${unknown}: ${Object.keys(APPS).join(", ")}`);

const relay = await openRelay();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
const at = mkdtempSync(path.join(tmpdir(), "frameworks-"));
process.on("exit", () => rmSync(at, { recursive: true, force: true }));
process.on("SIGINT", () => process.exit(130));

type Env = Partial<NodeJS.ProcessEnv>;
/** What the commands of an app know of this machine: where programs are, and the relay. */
const known = (dir: string): Env => ({
  PATH: `${dir}/node_modules/.bin:${process.env.PATH}`,
  HOME: at,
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
  return { page, wrong, status: res?.status() };
}

/** Starts an app, visits it, then stops all that it started. `id` is the key it is to ask with. */
async function visit({ inBrowser }: App, dir: string, command: string, env: Env, id: string, port = PORT) {
  const site = `http://localhost:${port}`;
  const to = (slug: string) => site + (inBrowser ? `/?slug=${slug}` : `/games/${slug}`);
  const up = () =>
    fetch(site).then(
      // Nuxt answers 503 while it gets ready.
      ({ status }) => status !== 503,
      () => false,
    );
  if (await up()) throw new Error(`Something else answers at ${site}`);
  const own = { ...known(dir), ...env } as NodeJS.ProcessEnv;
  const child = spawn("sh", ["-c", command], { cwd: dir, env: own, detached: true });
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
    if (!(await game.page.content()).includes("/t_cover_big/")) throw new Error("No cover");
    if (game.wrong.length) throw new Error(`In the console: ${game.wrong.join("\n")}`);
    if (!relay.ids.has(id) || relay.ids.size > 1) throw new Error(`Its key is ${[...relay.ids]}, not ${id}`);

    const none = await open(to("no-such-game-at-all"));
    if (inBrowser) await none.page.getByText(inBrowser.none).waitFor();
    else if (none.status !== 404) throw new Error(`${none.status} for a game that does not exist`);

    // The file keeps its answer for the next visitor, where the pages are made on the server.
    const before = relay.seen.length;
    await (await open(to(GAME.slug))).page.getByText(GAME.name).first().waitFor();
    if (!inBrowser && relay.seen.length > before) throw new Error("It asks IGDB again for the same game");
    const together = await Promise.all(TEN.map(async (slug) => (await fetch(to(slug))).status));
    if (together.some((status) => status !== 200)) throw new Error(`Ten at once: ${together}`);
    // Ten clients of a Worker may go over IGDB's four a second: igdb-kit asks again.
    const wrong = relay.seen.find((status) => ![200, 429].includes(status));
    if (wrong) throw new Error(`IGDB answered ${wrong}`);
  } catch (error) {
    throw new Error(`${command}: ${error}\n${said.slice(-3_000)}`);
  } finally {
    for (const context of browser.contexts()) await context.close();
    try {
      // The shell, its server and what the server started are one group.
      if (child.pid) process.kill(-child.pid, "SIGKILL");
    } catch {
      // It had stopped by itself.
    }
    while (await up()) await Bun.sleep(50);
  }
}

for (const [name, app] of Object.entries(APPS)) {
  if (names.length && !names.includes(name)) continue;
  const dir = path.join(at, name);
  const env = `TWITCH_CLIENT_ID=dotenv\nTWITCH_CLIENT_SECRET=${SECRET}\n`;
  const files = {
    "package.json": '{ "private": true, "type": "module" }',
    ".env": env,
    ...app.starter,
    ...filesOf(md, app),
  };
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), text);
  }
  const quiet = "--ignore-scripts --no-audit --no-fund --loglevel=error";
  await run(dir, `npm install ${quiet} igdb-kit ${app.packages.join(" ")}`, settings);
  await run(dir, app.types, known(dir));
  await visit(app, dir, app.dev, {}, "dotenv", app.inBrowser?.port);
  if (app.build) {
    const [command, folder] = app.build;
    await run(dir, command, known(dir));
    const built = [
      ...new Bun.Glob("**/*").scanSync({ cwd: path.join(dir, folder), dot: true, absolute: true }),
    ];
    const leak = built.find((file) => readFileSync(file, "latin1").includes(SECRET));
    if (leak || !built.length)
      throw new Error(`${name}: ${leak ? `${leak} holds the secret` : "nothing is built"}`);
  }
  rmSync(path.join(dir, ".env"));
  await visit(app, dir, app.start, { TWITCH_CLIENT_ID: "host", TWITCH_CLIENT_SECRET: "host" }, "host");

  const version = (of = "") =>
    JSON.parse(readFileSync(path.join(dir, "node_modules", of, "package.json"), "utf8")).version;
  record[name] = {
    on: new Date().toISOString().slice(0, 10),
    version: version(app.packages[0]),
    kit: version("igdb-kit"),
    mark: markOfApp(md, app),
  };
  console.log(name, record[name]);
  rmSync(dir, { recursive: true });
}
await browser.close();
const ran = Object.fromEntries(
  Object.keys(APPS).flatMap((name) => (record[name] ? [[name, record[name]]] : [])),
);
await Bun.write(RECORD, `${JSON.stringify(ran, null, 2)}\n`);
await Bun.write(guideFile("frameworks"), written(md, ran));
process.exit();
