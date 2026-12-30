import { afterAll, expect, spyOn, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { askNpm, JUST_PUBLISHED_MS } from "./npm";

test("npm is asked for a version until it serves it, or until the time is over", async () => {
  let now = 0;
  let asleep = false;
  const clock = spyOn(performance, "now").mockImplementation(() => now);
  const sleep = spyOn(Bun, "sleep").mockImplementation(async (ms) => {
    asleep = true;
    await null;
    asleep = false;
    now += Number(ms);
  });
  const npm = spyOn(globalThis, "fetch");
  const limit = spyOn(AbortSignal, "timeout");
  /** What `askNpm()` gives when npm answers this in turn, then the last one for good: after how many requests and seconds. */
  const asked = async (answers: (number | Error)[], patienceMs?: number, spec = "igdb-kit@0.2.0") => {
    now = 0;
    npm.mockClear();
    limit.mockClear();
    npm.mockImplementation((async () => {
      if (asleep) throw new Error("asked before the end of the pause");
      const answer = answers.length > 1 ? answers.shift() : answers[0];
      if (answer instanceof Error) throw answer;
      return new Response(null, { status: answer });
    }) as unknown as typeof fetch);
    const answer = await askNpm(spec, patienceMs);
    return [answer, npm.mock.calls.length, now / 1000];
  };
  try {
    expect(await asked([200], 0, "@scope/kit@0.2.0")).toEqual([200, 1, 0]);
    expect(npm.mock.lastCall?.[0]).toBe("https://registry.npmjs.org/@scope/kit/0.2.0");
    expect(await asked([404])).toEqual([404, 1, 0]);
    expect(await asked([503])).toEqual([503, 1, 0]);
    const unclear = [404, 503, new Error("reset"), 302, 204, 200];
    expect(await asked(unclear, JUST_PUBLISHED_MS)).toEqual([200, 6, 75]);
    // Each request has its own ten seconds, and is not led to another page.
    expect(limit.mock.calls).toEqual(Array(6).fill([10_000]));
    expect(npm.mock.calls.every(([, init]) => (init as RequestInit).redirect === "manual")).toBe(true);
    expect(await asked([404], JUST_PUBLISHED_MS)).toEqual([404, 33, 480]);
    expect(await asked([new Error("reset")], 20_000)).toEqual(["reset", 3, 20]);
  } finally {
    for (const mock of [clock, sleep, npm, limit]) mock.mockRestore();
  }
});

const box = mkdtempSync(join(tmpdir(), "sync-releases-"));
afterAll(() => rmSync(box, { recursive: true, force: true }));

// Git names the repository to a program that it starts, such as a hook: these would write there. Nor does a
// test follow the settings of whoever runs it.
const env = {
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_"))),
  GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
};

/**
 * A repository of these versions, a commit each, then a commit that sets none. Its pretend `gh` writes down
 * what it is asked.
 */
function repository(...versions: string[]) {
  const root = mkdtempSync(join(box, "repository-"));
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, env, encoding: "utf8" }).trim();
  const author = ["-c", "user.name=t", "-c", "user.email=t@example.com"];
  const folder = join(root, "packages/igdb-kit");
  mkdirSync(folder, { recursive: true });
  git("init", "-q");
  const commits: Record<string, string> = {};
  let changelog = "";
  for (const version of versions) {
    changelog = `## ${version}\n\nThe text of ${version}.\n\n${changelog}`;
    writeFileSync(join(folder, "CHANGELOG.md"), `# igdb-kit\n\n${changelog}`);
    const manifest = { name: "igdb-kit", version, homepage: "https://docs.example" };
    writeFileSync(join(folder, "package.json"), JSON.stringify(manifest, null, 2));
    git("add", "-A");
    git(...author, "commit", "-qm", version);
    commits[version] = git("rev-parse", "HEAD");
  }
  git(...author, "commit", "-qm", "docs", "--allow-empty");

  mkdirSync(join(root, "bin"));
  const gh = `#!/bin/sh
if [ "$1" = api ]; then echo "$GH_KNOWS"; exit; fi
echo "$*" >> "$GH_LOG"
cat >> "$GH_LOG"
echo >> "$GH_LOG"
if [ -n "$GH_FAILS" ]; then echo "$GH_FAILS" >&2; exit 1; fi
`;
  writeFileSync(join(root, "bin/gh"), gh);
  chmodSync(join(root, "bin/gh"), 0o755);
  return { root, commits, git };
}

// npm answers what NPM says of a version, "0.2.0:503" or "0.2.0:200+60" after a minute, and 404 for any
// other. Time passes at once.
writeFileSync(
  join(box, "npm.ts"),
  `let late = 0;
const now = performance.now.bind(performance);
performance.now = () => now() + late;
Bun.sleep = async (ms) => {
  late += Number(ms);
};
const npm = new Map(process.env.NPM.split(" ").map((text) => text.split(":")));
globalThis.fetch = async (url) => {
  const [status, after = 0] = (npm.get(String(url).split("/").pop()) ?? "404").split("+").map(Number);
  return new Response(null, { status: late >= after * 1000 ? status : 404 });
};
`,
);

interface Run {
  npm: string;
  /** The version that has its release, and what that release says. */
  known?: string;
  notes?: string;
  /** The version that the run has just published. */
  published?: string;
  /** What `gh` answers to a creation that it refuses. */
  refused?: string;
  args?: string[];
}

/** Runs the script in a repository: what it asked of `gh`, what it printed, and how it ended. */
function sync({ root }: { root: string }, options: Run) {
  const {
    npm,
    known = "0.1.0",
    notes = `The text of ${known}.`,
    published,
    refused = "",
    args = [],
  } = options;
  const log = join(mkdtempSync(join(root, "run-")), "gh.log");
  const { stdout, stderr, exitCode } = Bun.spawnSync(
    [process.execPath, "--preload", join(box, "npm.ts"), join(import.meta.dir, "sync-releases.ts"), ...args],
    {
      cwd: root,
      env: {
        ...env,
        PATH: `${join(root, "bin")}${delimiter}${process.env.PATH}`,
        GITHUB_REPOSITORY: "7IBO/igdb-kit",
        GH_LOG: log,
        GH_KNOWS: JSON.stringify([`igdb-kit@${known}`, notes]),
        GH_FAILS: refused,
        NPM: npm,
        PUBLISHED: published ? `igdb-kit@${published}` : "",
      },
    },
  );
  // Each version here has its commit: only a crash writes there.
  expect(stderr.toString()).toBe("");
  const asked = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [];
  return { asked, said: stdout.toString().trim().split("\n"), exitCode };
}

// The pretend `gh` is a shell script.
test.skipIf(process.platform === "win32")("no release is made of a version that npm does not serve", () => {
  const repo = repository("0.1.0", "0.2.0", "0.3.0");
  const made = (version: string) => [
    `release create igdb-kit@${version} --repo 7IBO/igdb-kit --target ${repo.commits[version]} --title igdb-kit ${version} --notes-file - --latest=true`,
    `The text of ${version}.`,
  ];
  const creating = (version: string) =>
    `Creating igdb-kit@${version} on ${repo.commits[version]?.slice(0, 7)}`;
  const missing = (version: string) =>
    `::warning::igdb-kit@${version} has no release: npm does not have it. If its publication failed, start that job again, before the next version.`;
  const again = "Start this job again, not the whole run.";

  // Just published by this run, npm serves it six minutes later.
  expect(sync(repo, { npm: "0.2.0:200 0.3.0:200+360", published: "0.3.0" })).toEqual({
    asked: [...made("0.2.0"), ...made("0.3.0")],
    said: [creating("0.2.0"), creating("0.3.0")],
    exitCode: 0,
  });
  // Eight minutes are not enough: the job fails, and the version before becomes the latest release.
  expect(sync(repo, { npm: "0.2.0:200 0.3.0:200+481", published: "0.3.0" })).toEqual({
    asked: made("0.2.0"),
    said: [creating("0.2.0"), `::error::igdb-kit@0.3.0: npm has not served it for 8 minutes (404). ${again}`],
    exitCode: 1,
  });
  // The publication of another version failed: it is asked for once, and the job is green.
  expect(sync(repo, { npm: "0.2.0:200+1 0.3.0:200", published: "0.3.0" })).toEqual({
    asked: made("0.3.0"),
    said: [missing("0.2.0"), creating("0.3.0")],
    exitCode: 0,
  });
  expect(sync(repo, { npm: "0.2.0:200 0.3.0:200+1" })).toEqual({
    asked: made("0.2.0"),
    said: [creating("0.2.0"), missing("0.3.0")],
    exitCode: 0,
  });
  // npm says neither yes nor no.
  expect(sync(repo, { npm: "0.2.0:503 0.3.0:200" })).toEqual({
    asked: made("0.3.0"),
    said: [`::error::igdb-kit@0.2.0: npm does not say whether it has it (503). ${again}`, creating("0.3.0")],
    exitCode: 1,
  });

  expect(sync(repo, { npm: "0.2.0:200", args: ["--dry-run"] })).toEqual({
    asked: [],
    said: [creating("0.2.0"), missing("0.3.0")],
    exitCode: 0,
  });
});

test.skipIf(process.platform === "win32")("a text written by hand is the one published", () => {
  const repo = repository("0.1.0");
  const texts = join(repo.root, "packages/igdb-kit/releases");
  mkdirSync(texts);
  writeFileSync(join(texts, "0.1.0.md"), "By hand.\n");
  expect(sync(repo, { npm: "" })).toEqual({
    asked: ["release edit igdb-kit@0.1.0 --repo 7IBO/igdb-kit --notes-file -", "By hand."],
    said: ["Updating the notes of igdb-kit@0.1.0"],
    exitCode: 0,
  });
  expect(sync(repo, { npm: "", notes: "By hand." }).asked).toEqual([]);
});

test.skipIf(process.platform === "win32")("only a version newer than each release becomes the latest", () => {
  const repo = repository("0.1.0", "0.2.0", "0.3.0-next.0");
  const { asked } = sync(repo, { npm: "0.1.0:200 0.3.0-next.0:200", known: "0.2.0" });
  expect(asked.filter((line) => line.startsWith("release"))).toEqual([
    expect.stringMatching(/ igdb-kit@0\.1\.0 .* --notes-file - --latest=false$/),
    expect.stringMatching(/ igdb-kit@0\.3\.0-next\.0 .* --notes-file - --prerelease --latest=false$/),
  ]);
  // A prerelease is not the latest release: the one before it becomes so.
  expect(sync(repo, { npm: "0.2.0:200", known: "0.3.0-next.0" }).asked[0]).toEndWith("--latest=true");
});

test.skipIf(process.platform === "win32")("what GitHub refuses fails the job, with two exceptions", () => {
  const repo = repository("0.1.0", "0.2.0");
  const refused = (error: string) => {
    const { said, exitCode } = sync(repo, { npm: "0.2.0:200", refused: error });
    return [said.at(-1)?.split(" ")[0], exitCode];
  };
  expect(refused("HTTP 500")).toEqual(["::error::igdb-kit@0.2.0:", 1]);
  // Another run made it while this one waited for npm.
  expect(refused("HTTP 422: Validation Failed\nRelease.tag_name already exists")).toEqual(["Creating", 0]);
  // The token of the workflow cannot always tag an older commit.
  const denied = "HTTP 403: Resource not accessible by integration";
  expect(refused(denied)).toEqual(["::warning::igdb-kit@0.2.0", 0]);
  repo.git("checkout", "-q", String(repo.commits["0.2.0"]));
  expect(refused(denied)).toEqual(["::error::igdb-kit@0.2.0:", 1]);
});

test.skipIf(process.platform === "win32")("a release whose text has changed is written again", () => {
  expect(sync(repository("0.1.0"), { npm: "", notes: "An older text." })).toEqual({
    asked: ["release edit igdb-kit@0.1.0 --repo 7IBO/igdb-kit --notes-file -", "The text of 0.1.0."],
    said: ["Updating the notes of igdb-kit@0.1.0"],
    exitCode: 0,
  });
});
