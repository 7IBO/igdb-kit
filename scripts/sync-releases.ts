// Keeps one GitHub release per version of each package in sync with its CHANGELOG.md: the release is
// tagged `<name>@<version>` on the commit that set that version in package.json, and its notes are
// made from the version's changelog section (release-notes.ts). Missing releases are created (oldest
// first, so the newest stays "Latest") and edited notes are updated. Run by release.yml on each push to
// main, once the publish job is done; needs GH_TOKEN and the full git history. `--dry-run` reads the
// releases and prints what it would do, without changing any. A release that fails does not stop the
// others.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { JUST_PUBLISHED_MS, onNpm } from "./npm";
import { lf, releasesOf } from "./release-notes";

const dryRun = process.argv.includes("--dry-run");
const repo = process.env.GITHUB_REPOSITORY ?? "7IBO/igdb-kit";

const run = (command: string, args: string[], input?: string): string =>
  execFileSync(command, args, { encoding: "utf8", input, stdio: ["pipe", "pipe", "pipe"] }).trim();

/** Runs a gh command, returning its error output instead of throwing. */
function attempt(args: string[], input: string): string | undefined {
  try {
    run("gh", args, input);
    return undefined;
  } catch (error) {
    const { stderr, message } = error as { stderr?: string; message: string };
    return (stderr || message).trim();
  }
}

const head = run("git", ["rev-parse", "HEAD"]);
let failed = false;

/**
 * GitHub answers 403 "Resource not accessible by integration" when GITHUB_TOKEN creates the tag of a
 * version set by an older commit (seen backfilling 0.1.0 to 0.3.0). Those only warn, with the way to
 * create them; any other failure, or one on the pushed commit, fails the job.
 */
function report(tag: string, commit: string | undefined, error: string): void {
  if (commit !== undefined && commit !== head && /Resource not accessible by integration/.test(error)) {
    console.log(
      `::warning::${tag} needs a token allowed to tag older commits: run \`bun scripts/sync-releases.ts\` once with your own gh login. (${error})`,
    );
    return;
  }
  console.log(`::error::${tag}: ${error}`);
  failed = true;
}

/** The first commit whose package.json has this version: the one the release points to. */
function commitOf(dir: string, version: string): string | undefined {
  const log = run("git", [
    "log",
    "--reverse",
    "--format=%H",
    `-S"version": "${version}"`,
    "--",
    join(dir, "package.json"),
  ]);
  return log.split("\n")[0] || undefined;
}

// Read in a dry run too: it is a read, and without it every release looks missing.
const existing = new Map<string, string>();
{
  const lines = run("gh", [
    "api",
    "--paginate",
    `repos/${repo}/releases`,
    "--jq",
    ".[] | [.tag_name, .body] | @json",
  ]);
  for (const line of lines.split("\n").filter(Boolean)) {
    const [tag, body] = JSON.parse(line) as [string, string | null];
    existing.set(tag, lf(body ?? ""));
  }
}

for (const entry of readdirSync("packages")) {
  const dir = join("packages", entry);
  const changelogPath = join(dir, "CHANGELOG.md");
  if (!existsSync(changelogPath)) continue;
  const manifest = readFileSync(join(dir, "package.json"), "utf8");
  const { private: isPrivate, version: current } = JSON.parse(manifest);
  if (isPrivate) continue;
  const releases = releasesOf(manifest, readFileSync(changelogPath, "utf8"));
  const latest = releases.filter((r) => !r.version.includes("-")).at(-1)?.version;

  for (const { version, tag, title, body } of releases) {
    const online = existing.get(tag);
    if (online !== undefined) {
      if (online.trim() === body) continue;
      console.log(`Updating the notes of ${tag}`);
      const error = dryRun
        ? undefined
        : attempt(["release", "edit", tag, "--repo", repo, "--notes-file", "-"], body);
      if (error) report(tag, undefined, error);
      continue;
    }
    const commit = commitOf(dir, version);
    if (!commit) {
      console.warn(`Skipping ${tag}: no commit sets version ${version} in ${dir}/package.json`);
      continue;
    }
    // What this run has just published is set by an older commit when a first publication had failed.
    const patienceMs = version === current && process.env.PUBLISHED === "true" ? JUST_PUBLISHED_MS : 0;
    try {
      if (!(await onNpm(tag, patienceMs))) {
        if (patienceMs > 0) report(tag, commit, "npm does not serve it, five minutes after its publication");
        else console.log(`::warning::${tag} is not on npm: its release waits until it is`);
        continue;
      }
    } catch (error) {
      report(tag, commit, (error as Error).message);
      continue;
    }
    console.log(`Creating ${tag} on ${commit.slice(0, 7)}`);
    if (dryRun) continue;
    const error = attempt(
      [
        "release",
        "create",
        tag,
        "--repo",
        repo,
        "--target",
        commit,
        "--title",
        title,
        "--notes-file",
        "-",
        ...(version.includes("-") ? ["--prerelease"] : []),
        `--latest=${version === latest}`,
      ],
      body,
    );
    if (error) report(tag, commit, error);
  }
}

if (failed) process.exitCode = 1;
