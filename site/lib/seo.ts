// The title and description of every page, in the words people search with:
// "igdb release dates api", not the name of a menu. About 60 characters for
// a title with the site's name, 160 for a description, none twice: held by
// lib/seo.test.ts.
import refs from "../../packages/igdb-kit/codegen/reference-tables.json";
import fill from "../data/fill.json";
import { CLOSED, CLOSED_NOTE } from "./links";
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
  title: "IGDB ids: platforms, genres, game types",
  description:
    "The 34 lists of fixed values of the IGDB API with their ids, and the typed enum igdb-kit has for each: Platform.PlayStation5 is 167, Genre.Adventure is 31.",
};

export const FUNCTIONS = {
  title: "Every function of igdb-kit",
  description:
    "All the functions and methods of igdb-kit, by what they are for: building a query, reading rows, showing a game, webhooks, cache, errors.",
};

/**
 * The pages of functions, by topic (lib/functions.ts). A title opens on the
 * page's own heading, which names the tab and a shared link to someone who
 * knows no function of igdb-kit yet, then on what a search types: redisCache.
 */
export const TOPIC: Record<string, { title: string; description: string }> = {
  client: {
    title: "Client: createIGDB(), batch(), searchAll()",
    description:
      "The igdb-kit client and its options: credentials, retries, cache, hooks. Its methods: batch(), searchAll(), expand(), defineView(), raw().",
  },
  query: {
    title: "Building a query: select(), where(), sort()",
    description:
      "The methods that build an IGDB query with igdb-kit: select(), exclude(), where(), search(), sort(), limit(), offset(), cache(), and what each refuses.",
  },
  rows: {
    title: "Reading rows: findById(), count(), sync()",
    description:
      "How to read IGDB rows with igdb-kit: one by id, many by ids, those of a list of games, a total, every page of an endpoint, only what changed since.",
  },
  games: {
    title: "Queries on games: popular(), releases()",
    description:
      "The queries igdb-kit adds on games: rankings by popularity, a release calendar, a series, a company's catalog, a title or a store id to a game.",
  },
  conditions: {
    title: "Conditions: filter with any(), gte(), named()",
    description:
      "Every operator of where() by type of field, with the Apicalypse it sends, and the filters of games: mainGames(), developedBy(), releasedIn().",
  },
  releases: {
    title: "Release dates: releaseDate(), formatReleaseDate()",
    description:
      "Functions that pick the release date of a game for a region and a platform, list one per platform, and write it in the visitor's language.",
  },
  names: {
    title: "Names: localizedName(), localizedCover()",
    description:
      "Functions that give the title and the box art of a game for a locale, from IGDB's localizations and alternative names.",
  },
  languages: {
    title: "Languages and labels: createLabels()",
    description:
      "The languages a game supports, the names of languages and countries, and IGDB's genres, themes and platforms in nine languages.",
  },
  images: {
    title: "Images and logos: imageUrl(), bestImage()",
    description:
      "IGDB image addresses at every size, a srcset for sharp covers, and the best cover, background or logo to show for a game.",
  },
  companies: {
    title: "Companies: developers, publishers, companies()",
    description:
      "The developers, publishers, porting and supporting studios of a game, read from IGDB's involved_companies with the fields you selected.",
  },
  links: {
    title: "Stores and links: storeLinks(), externalIds()",
    description:
      "The Steam, PlayStation, Xbox, Epic and GOG pages of a game, its store ids, websites, Wikipedia article and videos, from IGDB's rows.",
  },
  ratings: {
    title: "Ratings and age ratings: ratingOf(), ageRating()",
    description:
      "The rating of a game with its number of votes, from critics or users, and its age rating by PEGI, ESRB, USK, CERO and the others.",
  },
  play: {
    title: "Playtime and players: timeToBeat(), multiplayer()",
    description:
      "The time a game takes to finish, its player counts and co-op modes for each platform, and the versions of a console.",
  },
  relations: {
    title: "Related games: relatedGames(), gameKind()",
    description:
      "The DLCs, expansions, remakes and editions of a game, its franchises, a list grouped by original game, and likely duplicates.",
  },
  errors: {
    title: "Errors: IGDBError, RateLimitError",
    description:
      "Every error igdb-kit throws, what causes it and what it carries: query refused, not found, rate limit, response too large, network, token.",
  },
  stores: {
    title: "Cache, tokens and rate limit: redisCache()",
    description:
      "Cache, token store and rate limiter of igdb-kit, in memory for one process or in Redis for several, with their options.",
  },
  webhooks: {
    title: "Webhooks: webhookRouter(), webhookHandler()",
    description:
      "Register IGDB webhooks, keep them in line with your code, verify and route each delivery by endpoint and operation.",
  },
  "proxy-mcp": {
    title: "Proxy and MCP server: igdbProxy()",
    description:
      "Call IGDB from a browser through your own server without giving your secret away, and give an assistant IGDB's data over MCP.",
  },
  schema: {
    title: "Schema: endpointSchema(), jsonSchema()",
    description:
      "IGDB's 91 endpoints as data: their fields, types and relations, or a JSON Schema for each, to create tables or check stored rows.",
  },
};

export const GUIDES = {
  title: "IGDB API guides for TypeScript",
  description:
    "How to show a game, search, list releases, rank by popularity and keep a copy of IGDB's data with igdb-kit, from the first query to production.",
};

export const CHANGELOG = {
  title: "Changelog",
  description:
    "What each version of igdb-kit adds, fixes or renames, with the IGDB API changes it follows. Read it before you upgrade: 0.x versions may rename.",
};

export const LEGAL = {
  title: "Legal notice",
  description:
    "Who publishes the docs of igdb-kit, where they are hosted, and what may be reused: the MIT license, and what remains IGDB's.",
};

export const PRIVACY = {
  title: "Privacy",
  description:
    "What the docs of igdb-kit do with your data: no account, no cookie, no audience measurement, and what becomes of a Twitch key you enter.",
};

/**
 * A guide's title in search results: its subject and the API, where its own
 * heading is read beside a menu. Getting started is the home page (HOME).
 */
export const GUIDE: Record<string, { title: string; description: string }> = {
  apicalypse: {
    title: "Apicalypse, IGDB's query language",
    description:
      "How to read or write an IGDB query: fields, search, sort, limit, and the filters of where, with the same in igdb-kit.",
  },
  client: {
    title: "IGDB rate limits, errors and cache",
    description:
      "What the IGDB API allows, from 4 requests a second to 500 rows an answer, how igdb-kit keeps to it, how to keep an answer, and what each error means.",
  },
  compared: {
    title: "igdb-kit, fetch and igdb-api-node compared",
    description:
      "The same needs with igdb-kit, fetch and IGDB's own client, run on the IGDB API: requests, covers received, code to write, and the other packages of npm.",
  },
  conventions: {
    title: "Naming and conventions",
    description:
      "The rules every part of igdb-kit follows: names, where options go, when a request leaves, dates, missing values, named ids and errors.",
  },
  display: {
    title: "Show a game: dates, studios, covers",
    description:
      "Turn IGDB rows into what a game page shows: release date, studios, store links, age rating, playtime, covers and logos, in the visitor's language.",
  },
  "finding-games": {
    title: "Search games with the IGDB API",
    description:
      "A search box over IGDB's games in every language, games from their Steam, GOG, Epic or Xbox ids, and from a store title with a score.",
  },
  frameworks: {
    title: "IGDB in Nuxt, SvelteKit, Astro, React",
    description:
      "Show an IGDB game in Next.js, Nuxt, SvelteKit, Astro, React Router, Hono, Express, Cloudflare Workers or React with Vite: where the key goes, and the code.",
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
      "Copy IGDB to your database with sync(), then only what changed: webhooks, deletions, endpoints without updated_at, and the schema.",
  },
  mcp: {
    title: "IGDB with an AI: MCP server, llms.txt",
    description:
      "Give an assistant the docs in Markdown and IGDB's data over MCP: a line for AGENTS.md, llms.txt, openapi.json, and npx igdb-kit mcp with your Twitch key.",
  },
  migrating: {
    title: "Migrate from igdb-api-node or fetch",
    description:
      "Move code that calls IGDB with fetch, igdb-api-node or apicalypse to igdb-kit, one query at a time, with a section for an AI assistant.",
  },
  nextjs: {
    title: "IGDB in a Next.js app",
    description:
      "Show IGDB games in Next.js with igdb-kit: the Twitch key on the server, one client, a page for each game cached for a day, and its cover with next/image.",
  },
  playstation: {
    title: "PlayStation ids and IGDB games",
    description:
      "Find the IGDB game of a PlayStation concept id, and go from a title id (PPSA, CUSA) to its concept: what IGDB holds of Sony's ids and what it does not.",
  },
  popularity: {
    title: "IGDB popularity and trending games",
    description:
      "Rank games by IGDB's PopScore with popular() and weightedPopular(), store snapshots, and see what climbed or fell with rankChanges().",
  },
  production: {
    title: "IGDB in production: servers, browser",
    description:
      "Share one IGDB token and rate limit between servers with Redis, run on serverless functions, query from the browser through a proxy, and watch the key.",
  },
  queries: {
    title: "Typed IGDB queries in TypeScript",
    description:
      "Select, filter, sort and page any IGDB endpoint with exact result types: relations by name, dates, filters for games, count and iterate, no Apicalypse by hand.",
  },
  "raw-api": {
    title: "IGDB API without a library: curl, Python",
    description:
      "Call the IGDB API from any language: get a Twitch key and a token, write an Apicalypse query, read images, limits and errors, with curl and Python examples.",
  },
  releases: {
    title: "Game release calendar with IGDB",
    description:
      "List the games released in a window with releases(): one entry per game, by region and platform, with exact, monthly and yearly dates.",
  },
  typescript: {
    title: "IGDB API with TypeScript: exact types",
    description:
      "The type of an IGDB answer from the fields you select, and thirteen common mistakes: what your editor says of each, and what the IGDB API answers.",
  },
};

const MOST = { title: 60, description: 160 };
/** The longest of several wordings that fits. */
const fit = (max: number, ...from: string[]) => from.find((t) => t.length <= max) ?? (from.at(-1) as string);

/** The rows of a table of fixed values, the ones people look up by id. IGDB holds one twice, and says so: its page leaves it out too. */
const valuesOf = (e: string) =>
  (refs as unknown as Record<string, RefRow[] | undefined>)[e]?.filter(
    (r) => !rowLabel(r).startsWith("DUPLICATE"),
  );

/** "igdb platform ids" is what people type, for a table of fixed values. */
export const endpointTitle = (e: string) =>
  fit(
    MOST.title - ` · ${NAME}`.length,
    ...(valuesOf(e)
      ? [`IGDB ${rowName(e).toLowerCase()} ids and names`, `IGDB ${rowName(e).toLowerCase()} ids`]
      : []),
    `IGDB ${e} endpoint: fields and queries`,
    `IGDB ${e}: fields and queries`,
    `IGDB ${e}: fields`,
    `IGDB ${e}`,
  );

/** A table IGDB does not describe gets one sentence built from what links to it. */
export function leadOf(endpoint: string): string {
  const lead = leads[endpoint];
  if (lead) return CLOSED.has(endpoint) ? `${lead} ${CLOSED_NOTE}` : lead;
  const from = [...new Set(relations(endpoint).from.map((p) => p.table))].slice(0, 3);
  const row = rowName(endpoint).toLowerCase();
  return from.length ? `One row per ${row}, read through ${from.join(", ")}.` : `One row per ${row}.`;
}

/** What a table holds, its size, then as many of its values, or of its fields, as the length lets in. */
export function endpointDescription(e: string): string {
  const table = (fill.tables as unknown as Record<string, { rows: number; filled: Record<string, number> }>)[
    e
  ];
  const own = valuesOf(e);
  const has = `${fields(e).length} fields`;
  const rows = table ? plural(table.rows, "row") : "";
  const order = USED[e] ?? [];
  const at = (r: RefRow) => order.indexOf(r.id) + 1 || 999;
  const names = own
    ? [...own].sort((a, b) => at(a) - at(b)).map((r) => `${rowLabel(r)} ${r.id}`)
    : fields(e)
        .filter((f) => !f.deprecated && !TECHNICAL.has(f.name))
        .sort(
          (a, b) =>
            said(e, a.name) - said(e, b.name) || (table?.filled[b.name] ?? 0) - (table?.filled[a.name] ?? 0),
        )
        .map((f) => f.name);
  // What the list names comes last before it: the rows of a small table, the fields of a large one.
  const start = `${leadOf(e)} ${own ? `${plural(own.length, "value")} with ${own.length > 1 ? "their ids" : "its id"}` : [rows, has].filter(Boolean).join(", ")}`;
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
/** What people look for in the large tables: by how full they are, games would give "name, url, game_type". */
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
