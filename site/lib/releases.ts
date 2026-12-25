import path from "node:path";
import { published } from "./written";

export const CHANGELOG_FILE = path.join(process.cwd(), "..", "packages", "igdb-kit", "CHANGELOG.md");

/**
 * The day of each version, as scripts/prebuild.ts read it from npm. Never a
 * fetch here: Next keeps its answer from one build to the next, and a version
 * just released has no day.
 */
export const releaseDates = (): Promise<Record<string, string>> => published().catch(() => ({}));

/**
 * What each minor version brought, in a few words, for the menu of the
 * changelog: numbers alone in a column tell nothing apart. A test asks for
 * the next version's as soon as a changeset calls for one, and never of a
 * release: without them, a version shows its number.
 */
export const BROUGHT: Record<string, string> = {
  "0.14": "Better search, fewer requests",
  "0.13": "Next.js 16, API in one file",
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
