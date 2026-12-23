import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { KIT } from "./schema";

const ROOT = path.join(process.cwd(), "..");
export const CHANGELOG_FILE = path.join(ROOT, "packages", "igdb-kit", "CHANGELOG.md");

export type Release = { version: string; date?: string; kind: "Breaking" | "New" | "Fixes" };
export type Versions = {
  /** The version these docs are built from, and its day on npm. */
  current: Release;
  /** What the docs already describe and npm does not have, with the version that will carry it. */
  next?: { version: string; changes: string[] };
  /** The releases before it, the last ones only. */
  earlier: Release[];
};

/** Releases the menu lists: the older ones are on the changelog. */
const RECENT = 5;

/**
 * The day of each version, as scripts/prebuild.ts read it from npm. Never a
 * fetch here: Next keeps its answer from one build to the next, and 0.12.5
 * had no day an hour after its release (23/12).
 */
export const releaseDates = (): Promise<Record<string, string>> =>
  readFile(path.join(process.cwd(), "public", "npm.json"), "utf8")
    .then(JSON.parse)
    .catch(() => ({}));

const day = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** The versions of a changelog, the newest first, with the largest kind of change each holds. */
export const releasesOf = (changelog: string): Release[] =>
  changelog
    .split(/^## (?=\d)/m)
    .slice(1)
    .map((part) => ({
      version: part.slice(0, part.indexOf("\n")).trim(),
      kind: part.includes("### Major Changes")
        ? "Breaking"
        : part.includes("### Minor Changes")
          ? "New"
          : "Fixes",
    }));

/** A changeset's bump and what it says, up to its first colon or full stop. */
export function changesetOf(text: string) {
  const [, head, body] = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) ?? [];
  const bump = head?.match(/"igdb-kit": (major|minor|patch)/)?.[1] as "major" | "minor" | "patch" | undefined;
  const said = body?.trim().split(/:\s|\.\s|\n/)[0];
  return bump && said ? { bump, said: said.replace(/\.$/, "") } : null;
}

/** The version a set of changes will have, as changesets counts it. */
export function bumped(version: string, bumps: readonly ("major" | "minor" | "patch")[]) {
  const [a = 0, b = 0, c = 0] = version.split(".").map(Number);
  if (bumps.includes("major")) return `${a + 1}.0.0`;
  return bumps.includes("minor") ? `${a}.${b + 1}.0` : `${a}.${b}.${c + 1}`;
}

let built: Promise<Versions> | undefined;
export const versions = () => (built ??= build());

async function build(): Promise<Versions> {
  const dates = await releaseDates();
  const all = releasesOf(await readFile(CHANGELOG_FILE, "utf8")).map((r) => {
    const at = dates[r.version];
    return at ? { ...r, date: day.format(new Date(at)) } : r;
  });
  const dir = path.join(ROOT, ".changeset");
  const files = (await readdir(dir)).filter((f) => f.endsWith(".md") && f !== "README.md").sort();
  const waiting = (
    await Promise.all(files.map(async (f) => changesetOf(await readFile(path.join(dir, f), "utf8"))))
  ).filter((c) => c !== null);
  const at = all.findIndex((r) => r.version === KIT.version);
  return {
    current: all[at] ?? { version: KIT.version, kind: "New" },
    next: waiting.length
      ? {
          version: bumped(
            KIT.version,
            waiting.map((c) => c.bump),
          ),
          changes: waiting.map((c) => c.said),
        }
      : undefined,
    earlier: all.slice(at + 1, at + 1 + RECENT),
  };
}
