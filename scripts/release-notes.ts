// What the GitHub release of a version says: first what can ask a reader to change their code, by the
// way it shows, then what is new and what is fixed, each on the sentence its changeset opens on. All of
// it comes from the version's section of CHANGELOG.md, which keeps the details. The release job installs
// nothing: what this file reads imports no package.
//
// `bun scripts/release-notes.ts [commit]` prints the notes of the newest version of a commit: by default
// the one that the "Version packages" pull request holds on GitHub, to read before it is merged.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { BROUGHT } from "../site/lib/releases";

/**
 * The lists of a changeset that ask for a change of code, in the order of a release, and their title
 * there. What gives no error comes first: nothing else tells the reader about it. CONTRIBUTING.md says
 * how to write them.
 */
export const GROUPS: Record<string, string> = {
  "Breaking changes, no error": "Results change, with no error",
  "Breaking changes, another error": "The error changes",
  "Breaking changes, it throws": "Now throws an error",
  "Breaking changes, in types only": "TypeScript only",
};

/** The first version with these notes: the ones before keep those they went out with. */
const SINCE = "0.14.2";

export interface Section {
  version: string;
  /** The section of the changelog under the version's title. */
  notes: string;
}

/** Line ends as GitHub stores them: a Windows checkout's CRLF would otherwise rewrite every release. */
export const lf = (text: string) => text.replace(/\r\n?/g, "\n");

/** The `## <version>` sections of a changesets changelog, with their notes. */
export function sections(changelog: string): Section[] {
  return lf(changelog)
    .split(/^## /m)
    .slice(1)
    .flatMap((part) => {
      const newline = part.indexOf("\n");
      const version = (newline === -1 ? part : part.slice(0, newline)).trim();
      if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) return [];
      return [{ version, notes: newline === -1 ? "" : part.slice(newline + 1).trim() }];
    });
}

const parts = (version: string) => version.split(/[.-]/).map((p) => (/^\d+$/.test(p) ? Number(p) : p));
export function compareVersions(a: string, b: string): number {
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return (x[i] as number) - (y[i] as number);
  // A prerelease comes before its release.
  if (x.length !== y.length) return x.length > 3 ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

/** The changes of a section by kind, each as its changeset wrote it. */
function changes(notes: string): { kind: string; text: string }[] {
  const [, ...blocks] = notes.split(/^### (Major|Minor|Patch) Changes$/m);
  return blocks.flatMap((block, i) =>
    i % 2 === 0
      ? []
      : block
          .split(/^- (?:[0-9a-f]{7,}: )?/m)
          .slice(1)
          .map((text) => ({ kind: blocks[i - 1] ?? "", text: text.replace(/^ {2}/gm, "").trim() })),
  );
}

/**
 * The items of the lists under a line that holds this title alone, each with the lines indented under it.
 * A line at the margin ends the list: release-notes.test.ts refuses a changeset that holds one there.
 */
export function listUnder(title: string, change: string): string[] {
  const items: string[] = [];
  let inside = false;
  let blank = "";
  for (const line of change.split("\n")) {
    if (!line.trim()) {
      blank += "\n";
      continue;
    }
    if (line.trimEnd() === `${title}:`) inside = true;
    else if (inside && line.startsWith("- ")) items.push(line);
    else if (inside && line.startsWith("  ")) items.push(`${items.pop() ?? ""}${blank}\n${line}`);
    else inside = false;
    blank = "";
  }
  return items;
}

const COUNTS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const count = (n: number) => COUNTS[n] ?? String(n);

/** What the reader has to do, out of so many changes, so many with no error, so many in types only. */
function toDo(all: number, silent: number, typed: number): string {
  const many = count(all).replace(/^./, (letter) => letter.toUpperCase());
  const changes = `${many} change${all > 1 ? "s" : ""} can ask you to change your code`;
  if (typed === all) return `${changes}, in types only: your type check shows where.`;
  const quiet = silent ? `, ${silent < all ? `${count(silent)} of them ` : ""}with no error` : "";
  const where = all > 1 ? "each call below, in this order" : "the call below";
  return `${changes}${quiet}. Once upgraded, run your type check, then search your code for ${where}.`;
}

/** The notes of a version, `homepage` being the address of the docs. */
export function releaseNotes({ version, notes }: Section, homepage: string): string {
  const all = changes(notes);
  const under = (title: string) => all.flatMap(({ text }) => listUnder(title, text));
  const said = (kind: string) => all.filter((c) => c.kind === kind).map((c) => `- ${c.text.split("\n")[0]}`);

  const groups = Object.entries(GROUPS).map(([title, shown]) => ({ shown, items: under(title) }));
  const breaking = groups.reduce((sum, { items }) => sum + items.length, 0);
  const [silent = 0, , , typed = 0] = groups.map(({ items }) => items.length);

  const list = (title: string, items: string[]) => (items.length ? [title, items.join("\n")] : []);
  const brought = version.endsWith(".0") && BROUGHT[version.slice(0, -2)];
  return [
    ...(brought ? [`${brought}.`] : []),
    ...(breaking ? [toDo(breaking, silent, typed), "## Breaking changes"] : []),
    ...groups.flatMap(({ shown, items }) => list(`### ${shown}`, items)),
    ...list("## Deprecated", under("Deprecated")),
    ...list("## New and changed", [...said("Major"), ...said("Minor")]),
    ...list("## Fixes and small changes", said("Patch")),
    `Every detail: [changelog](${homepage}/changelog#v${version}).`,
  ].join("\n\n");
}

export interface Release {
  version: string;
  tag: string;
  title: string;
  /** What it says on GitHub. */
  body: string;
}

/** Reads a file of a package, or gives nothing when it does not exist. */
export type Read = (file: string) => string | undefined;

/** Reads the files of the package in this folder. */
export const from =
  (dir: string): Read =>
  (file) =>
    existsSync(join(dir, file)) ? readFileSync(join(dir, file), "utf8") : undefined;

/**
 * The releases of a package, oldest first, from its package.json and its changelog. A version whose text is
 * in `releases/<version>.md` was written by hand, and says that.
 */
export function releasesOf(read: Read): Release[] {
  const needed = (file: string) => {
    const text = read(file);
    if (text === undefined) throw new Error(`No ${file} to make the releases from`);
    return text;
  };
  const { name, homepage } = JSON.parse(needed("package.json")) as { name: string; homepage: string };
  return sections(needed("CHANGELOG.md"))
    .sort((a, b) => compareVersions(a.version, b.version))
    .map((section) => {
      const { version, notes } = section;
      const title = `${name} ${version}`;
      const byHand = read(`releases/${version}.md`);
      const made = compareVersions(version, SINCE) >= 0 ? releaseNotes(section, homepage) : notes || title;
      return { version, tag: `${name}@${version}`, title, body: byHand ? lf(byHand).trim() : made };
    });
}

if (import.meta.main) {
  const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" });
  let commit = process.argv[2];
  if (!commit) {
    // As GitHub has it now: a copy of the branch stays here once its pull request is merged.
    try {
      git("fetch", "--quiet", "origin", "changeset-release/main");
    } catch {
      console.error(
        'No "Version packages" pull request could be read: none is open, or GitHub did not answer.',
      );
      process.exit(1);
    }
    commit = "FETCH_HEAD";
  }
  const files = git("ls-tree", "-r", "--name-only", commit, "packages/igdb-kit").split("\n");
  const newest = releasesOf((file) => {
    const path = `packages/igdb-kit/${file}`;
    return files.includes(path) ? git("show", `${commit}:${path}`) : undefined;
  }).at(-1);
  if (!newest) throw new Error(`No version in the changelog of ${commit}`);
  // Beside the notes, not among them: a file takes them alone.
  console.error(`${newest.title}, as of ${git("log", "-1", "--format=%h, %cd", commit)}`);
  console.log(newest.body);
}
