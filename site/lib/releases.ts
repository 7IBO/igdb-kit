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

/**
 * What each minor version brought, in a few words, for the menu of the
 * changelog: twelve numbers in a column told nothing apart (23/12). A test
 * asks for the words of every version but the latest.
 */
export const BROUGHT: Record<string, string> = {
  "0.12": "Duplicate games, awards",
  "0.11": "Webhook routes, ratings",
  "0.10": "MCP server, rank changes",
  "0.9": "Covers and logos moved",
  "0.8": "Field lists, kinds of game",
  "0.7": "Stricter locale types",
  "0.6": "Match by title, languages",
  "0.5": "One set of names",
  "0.4": "Filters by company name",
  "0.3": "Game helpers, linked data",
  "0.2": "Cache, Redis, proxy",
  "0.1": "First release",
};
