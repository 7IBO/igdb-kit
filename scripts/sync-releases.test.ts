import { afterAll, expect, spyOn, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { JUST_PUBLISHED_MS, onNpm } from "./npm";

test("a version is on npm once its address answers, and nothing else is a yes or a no", async () => {
  let now = 0;
  const clock = spyOn(Date, "now").mockImplementation(() => now);
  const sleep = spyOn(Bun, "sleep").mockImplementation(async (ms) => {
    now += Number(ms);
  });
  const npm = spyOn(globalThis, "fetch");
  /** What `onNpm()` says when npm gives these answers in turn, then the last one for good. */
  const said = async (answers: (number | Error)[], patienceMs?: number) => {
    now = 0;
    npm.mockClear();
    npm.mockImplementation((async () => {
      const answer = answers.length > 1 ? answers.shift() : answers[0];
      if (answer instanceof Error) throw answer;
      return new Response(null, { status: answer });
    }) as unknown as typeof fetch);
    const result = await onNpm("igdb-kit@0.2.0", patienceMs).catch((error: Error) => error.message);
    return [result, npm.mock.calls.length, now / 1000];
  };
  try {
    expect(await said([200])).toEqual([true, 1, 0]);
    expect(String(npm.mock.calls[0]?.[0])).toBe("https://registry.npmjs.org/igdb-kit/0.2.0");
    expect(await said([404])).toEqual([false, 1, 0]);
    expect(await said([404, 503, new Error("reset"), 200], JUST_PUBLISHED_MS)).toEqual([true, 4, 45]);
    expect(await said([404], JUST_PUBLISHED_MS)).toEqual([false, 21, 300]);
    const unclear = "npm did not say whether it has igdb-kit@0.2.0:";
    expect(await said([503])).toEqual([`${unclear} 503`, 1, 0]);
    expect(await said([new Error("reset")], 20_000)).toEqual([`${unclear} reset`, 3, 20]);
  } finally {
    for (const mock of [clock, sleep, npm]) mock.mockRestore();
  }
});

const box = mkdtempSync(join(tmpdir(), "sync-releases-"));
afterAll(() => rmSync(box, { recursive: true, force: true }));

/**
 * A repository of three versions, a commit each, then one that sets none. Its pretend `gh` knows the
 * first one's release.
 */
function repository(): void {
  const git = (...args: string[]) => execFileSync("git", args, { cwd: box, stdio: "pipe" });
  const author = ["-c", "user.name=t", "-c", "user.email=t@example.com"];
  const folder = join(box, "packages/igdb-kit");
  mkdirSync(folder, { recursive: true });
  git("init", "-q");
  let changelog = "";
  for (const version of ["0.1.0", "0.2.0", "0.3.0"]) {
    changelog = `## ${version}\n\nThe text of ${version}.\n\n${changelog}`;
    writeFileSync(join(folder, "CHANGELOG.md"), `# igdb-kit\n\n${changelog}`);
    const manifest = { name: "igdb-kit", version, homepage: "https://docs.example" };
    writeFileSync(join(folder, "package.json"), JSON.stringify(manifest, null, 2));
    git("add", "-A");
    git(...author, "commit", "-qm", version);
  }
  git(...author, "commit", "-qm", "docs", "--allow-empty");
  mkdirSync(join(box, "bin"));
  const known = JSON.stringify(["igdb-kit@0.1.0", "The text of 0.1.0."]);
  writeFileSync(
    join(box, "bin/gh"),
    `#!/bin/sh\n[ "$1" = api ] && echo '${known}' && exit\necho "$2 $3" >> "$GH_LOG"\ncat > /dev/null\n`,
  );
  chmodSync(join(box, "bin/gh"), 0o755);
  // npm has the versions that NPM_HAS names, some of them after a few seconds. Time passes at once.
  writeFileSync(
    join(box, "npm.ts"),
    `let late = 0;
const now = Date.now;
Date.now = () => now() + late;
Bun.sleep = async (ms) => {
  late += Number(ms);
};
const has = new Map(process.env.NPM_HAS.split(" ").map((version) => version.split("+")));
globalThis.fetch = async (url) => {
  const version = String(url).split("/").pop();
  return new Response(null, { status: has.has(version) && late >= Number(has.get(version) ?? 0) * 1000 ? 200 : 404 });
};
`,
  );
}

/** Runs the script in that repository: what it asked of `gh`, what it printed, and how it ended. */
function sync(npmHas: string, published: boolean, ...args: string[]) {
  if (!existsSync(join(box, "bin"))) repository();
  const log = join(mkdtempSync(join(box, "run-")), "gh.log");
  const script = join(import.meta.dir, "sync-releases.ts");
  const { stdout, stderr, exitCode } = Bun.spawnSync(
    [process.execPath, "--preload", join(box, "npm.ts"), script, ...args],
    {
      cwd: box,
      env: {
        ...process.env,
        PATH: `${join(box, "bin")}${delimiter}${process.env.PATH}`,
        GH_LOG: log,
        NPM_HAS: npmHas,
        PUBLISHED: String(published),
      },
    },
  );
  // What it cannot do goes to the output: here, only a crash would say why.
  expect(stderr.toString()).toBe("");
  const asked = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [];
  return { asked, said: stdout.toString().trim().split("\n"), exitCode };
}

// Its pretend `gh` is a shell script.
test.skipIf(process.platform === "win32")("no release is made of a version that npm does not have", () => {
  const creating = (version: string) => expect.stringMatching(`^Creating igdb-kit@${version} on \\w{7}$`);
  const waiting = (version: string) =>
    `::warning::igdb-kit@${version} is not on npm: its release waits until it is`;

  // Just published by this run: npm serves it after three minutes.
  expect(sync("0.2.0 0.3.0+180", true)).toEqual({
    asked: ["create igdb-kit@0.2.0", "create igdb-kit@0.3.0"],
    said: [creating("0.2.0"), creating("0.3.0")],
    exitCode: 0,
  });
  // It has five of them, then the job fails.
  expect(sync("0.2.0 0.3.0+301", true)).toEqual({
    asked: ["create igdb-kit@0.2.0"],
    said: [
      creating("0.2.0"),
      "::error::igdb-kit@0.3.0: npm does not serve it, five minutes after its publication",
    ],
    exitCode: 1,
  });
  // Any other version is asked for once, and the job is green: its publication failed in an older run.
  expect(sync("0.2.0+1 0.3.0", true)).toEqual({
    asked: ["create igdb-kit@0.3.0"],
    said: [waiting("0.2.0"), creating("0.3.0")],
    exitCode: 0,
  });
  expect(sync("0.2.0 0.3.0+1", false)).toEqual({
    asked: ["create igdb-kit@0.2.0"],
    said: [creating("0.2.0"), waiting("0.3.0")],
    exitCode: 0,
  });

  expect(sync("0.2.0", false, "--dry-run")).toEqual({
    asked: [],
    said: [creating("0.2.0"), waiting("0.3.0")],
    exitCode: 0,
  });
});
