import { readFile } from "node:fs/promises";
import path from "node:path";

export const CHANGELOG_FILE = path.join(process.cwd(), "..", "packages", "igdb-kit", "CHANGELOG.md");

/**
 * The day of each version, as scripts/prebuild.ts read it from npm. Never a
 * fetch here: Next keeps its answer from one build to the next, and 0.12.5
 * had no day an hour after its release (23/12).
 */
export const releaseDates = (): Promise<Record<string, string>> =>
  readFile(path.join(process.cwd(), "public", "npm.json"), "utf8")
    .then(JSON.parse)
    .catch(() => ({}));
