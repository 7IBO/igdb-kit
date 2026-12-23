// The title and description of every page, in the words people search with:
// "igdb release dates api", not the name of a menu. About 60 characters for
// a title with the site's name, 160 for a description, none twice: held by
// lib/seo.test.ts.
import refs from "../../packages/igdb-kit/codegen/reference-tables.json";
import fill from "../data/fill.json";
import { fields, leads, relations, rowName, USED } from "./schema";
import { NAME } from "./site";
import { plural } from "./summary";
import { type RefRow, rowLabel } from "./tables";

export const HOME = {
  title: "igdb-kit: typed IGDB API client for Node.js and Bun",
  description:
    "TypeScript client for the IGDB API: exact result types, typed filters, batching, rate limit and Twitch tokens handled. Every endpoint, with queries to run.",
};

export const INDEX = {
  title: "IGDB API reference: every endpoint",
  description:
    "The 91 endpoints of the IGDB API by domain, from games and companies to release dates, each with its typed fields, its links and a query to run in the page.",
};

export const ENUMS = {
  title: "IGDB enums: platforms, genres, game types",
  description:
    "Every fixed value of IGDB with its id, as igdb-kit's typed constants: Platform.PlayStation5, GameType.MainGame, ReleaseDateStatus.FullRelease and the rest.",
};

export const GUIDES = {
  title: "IGDB API guides for TypeScript",
  description:
    "How to search games, link stores, show release dates, rank by popularity and keep a local copy of IGDB's data with igdb-kit, in reading order.",
};

export const CHANGELOG = {
  title: "Changelog",
  description:
    "What each version of igdb-kit adds, fixes or renames, with the IGDB API changes it follows. Read it before you upgrade: 0.x versions may rename.",
};

/** A guide's title in search results: its subject and the API, where its own heading is read beside a menu. */
export const GUIDE: Record<string, { title: string; description: string }> = {
  client: {
    title: "IGDB rate limit, batching and cache",
    description:
      "How igdb-kit keeps to IGDB's 4 requests per second: shared limiter, retries after a 429, multiqueries, cache, Redis for several servers, browser proxy.",
  },
  compared: {
    title: "igdb-kit and the raw IGDB API compared",
    description:
      "What the IGDB API gives you, what you write by hand with fetch and Apicalypse, and what igdb-kit does instead, line by line.",
  },
  conventions: {
    title: "Naming and conventions",
    description:
      "The rules every part of igdb-kit follows: names, where options go, dates, missing values, named ids, read-only rows and errors.",
  },
  display: {
    title: "Show a game: dates, studios, covers",
    description:
      "Turn IGDB rows into what a game page shows: release date, studios, store links, age rating, playtime, covers and logos, in the visitor's language.",
  },
  "finding-games": {
    title: "Search games with the IGDB API",
    description:
      "Search IGDB by text in every language, by Steam, GOG, Epic or Xbox id, or from a store title with a score, and find duplicate games.",
  },
  languages: {
    title: "IGDB game titles in other languages",
    description:
      "Localized titles, regions, countries and language names from the IGDB API, following a locale such as fr-FR or ja.",
  },
  "linked-data": {
    title: "DLCs, editions and series with IGDB",
    description:
      "Read a game's editions, DLCs, remakes, bundles and series from the IGDB API in one request, and rows that point to many games at once.",
  },
  "local-copy": {
    title: "Sync IGDB to your own database",
    description:
      "Copy IGDB tables to your database with sync(), then only what changed: webhooks, deletions, tables without updated_at, and the schema.",
  },
  mcp: {
    title: "IGDB MCP server for AI assistants",
    description:
      "Run npx igdb-kit mcp to let Claude, Cursor and other MCP clients read IGDB with your own Twitch key. Setup, tools, and use in your own server.",
  },
  migrating: {
    title: "Migrate from igdb-api-node or fetch",
    description:
      "Move code that calls IGDB with fetch, igdb-api-node or apicalypse to igdb-kit, one query at a time, with a section for an AI assistant.",
  },
  popularity: {
    title: "IGDB popularity and trending games",
    description:
      "Rank games by IGDB's PopScore with popular() and weightedPopular(), store snapshots, and see what climbed or fell with rankChanges().",
  },
  queries: {
    title: "Typed IGDB queries in TypeScript",
    description:
      "Select, filter, sort and page any IGDB endpoint with exact result types: relations by name, dates, named filters, count and iterate, no Apicalypse by hand.",
  },
  releases: {
    title: "Game release calendar with IGDB",
    description:
      "List the games released in a window with releases(): one entry per game, by region and platform, with exact, monthly and yearly dates.",
  },
};

const MOST = { title: 60, description: 160 };
/** The longest of several wordings that fits. */
const fit = (max: number, ...from: string[]) => from.find((t) => t.length <= max) ?? (from.at(-1) as string);

export const endpointTitle = (e: string) =>
  fit(
    MOST.title - ` · ${NAME}`.length,
    `IGDB ${e} endpoint: fields and queries`,
    `IGDB ${e}: fields and queries`,
    `IGDB ${e}: fields`,
    `IGDB ${e}`,
  );

/** A table IGDB does not describe gets one sentence built from what links to it. */
export function leadOf(endpoint: string): string {
  if (leads[endpoint]) return leads[endpoint];
  const from = [...new Set(relations(endpoint).from.map((p) => p.split(".")[0]))].slice(0, 3);
  const row = rowName(endpoint).toLowerCase();
  return from.length ? `One row per ${row}, read through ${from.join(", ")}.` : `One row per ${row}.`;
}

/** What a table holds, its size, then as many of its values, or of its fields, as the length lets in. */
export function endpointDescription(e: string): string {
  const table = (fill.tables as unknown as Record<string, { rows: number; filled: Record<string, number> }>)[
    e
  ];
  const own = (refs as unknown as Record<string, RefRow[]>)[e];
  const has = `${fields(e).length} fields`;
  const rows = table ? plural(table.rows, "row") : "";
  const order = USED[e] ?? [];
  const at = (r: RefRow) => order.indexOf(r.id) + 1 || 999;
  const names = own
    ? own.toSorted((a, b) => at(a) - at(b)).map(rowLabel)
    : fields(e)
        .filter((f) => !f.deprecated && !TECHNICAL.has(f.name))
        .sort(
          (a, b) =>
            said(e, a.name) - said(e, b.name) || (table?.filled[b.name] ?? 0) - (table?.filled[a.name] ?? 0),
        )
        .map((f) => f.name);
  // What the list names comes last before it: the rows of a small table, the fields of a large one.
  const start = `${leadOf(e)} ${(own ? [has, rows] : [rows, has]).filter(Boolean).join(", ")}`;
  const end = start.length > MOST.description - 40 ? "." : ". Typed, with a query to run.";
  let list = "";
  for (const name of names) {
    const next = list ? `${list}, ${name}` : `: ${name}`;
    if (start.length + next.length + end.length > MOST.description) break;
    list = next;
  }
  return `${start}${list}${end}`;
}
const TECHNICAL = new Set(["id", "checksum", "created_at", "updated_at", "slug"]);
/** What people look for in the large tables: by how full they are, games came out as "name, url, game_type". */
const SOUGHT: Record<string, string[]> = {
  companies: ["name", "logo", "developed", "published", "country", "parent"],
  events: ["name", "start_time", "games", "videos", "live_stream_url"],
  games: ["name", "cover", "release_dates", "platforms", "genres", "involved_companies", "rating"],
  platforms: ["name", "platform_logo", "generation", "platform_family", "versions"],
  search: ["name", "game", "character", "company", "platform"],
};
/** The ones sought first, then the others, then what only a machine reads. */
const said = (e: string, name: string) => {
  const at = SOUGHT[e]?.indexOf(name) ?? -1;
  if (at >= 0) return at;
  return /^(alpha_channel|animated|trusted|url|.*_format)$/.test(name) ? 200 : 100;
};
