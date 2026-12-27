# igdb-kit

[![npm](https://img.shields.io/npm/v/igdb-kit)](https://www.npmjs.com/package/igdb-kit)
[![CI](https://github.com/7IBO/igdb-kit/actions/workflows/release.yml/badge.svg?branch=main)](https://github.com/7IBO/igdb-kit/actions/workflows/release.yml)
[![license](https://img.shields.io/npm/l/igdb-kit)](https://github.com/7IBO/igdb-kit/blob/main/LICENSE)

A fully typed client for [IGDB](https://api-docs.igdb.com/), Twitch's video game database: almost 400,000 games with their dates, covers, studios, stores and ratings. For Node.js, Bun and Cloudflare Workers, and for the browser through your own proxy.

**[Docs](https://igdb-kit.7ibo.dev)**: the guides, every function, and all 91 endpoints with queries to run in the page.

- **Exact result types.** The type of every answer is inferred from the fields you select, and field paths are checked at compile time and again before the request leaves.
- **Generated from the official schema.** All 91 endpoints, with descriptions, the ids of its fixed values by name (`Platform.PlayStation5`) and none of the fields IGDB replaced.
- **Requests handled for you.** A shared rate limit that backs off after a 429, tokens renewed before they expire, and concurrent queries grouped into multiqueries automatically.
- **Functions for real pages.** Search in every language, match store titles, family and series of a game, popularity, release calendar, and what a page shows in the visitor's language.

> Versions 0.x may change the API between minor releases. See the [changelog](https://igdb-kit.7ibo.dev/changelog).

## Install

```sh
npm install igdb-kit
# or
bun add igdb-kit
```

You need a Twitch application: create one in the [Twitch developer console](https://dev.twitch.tv/console/apps) and use its client id and client secret ([step by step](https://igdb-kit.7ibo.dev/guides/raw-api#get-a-key)). The client secret must stay on the server.

## Quick start

```ts
import { createIGDB, Platform } from "igdb-kit";

const igdb = createIGDB({
  clientId: process.env.TWITCH_CLIENT_ID!,
  clientSecret: process.env.TWITCH_CLIENT_SECRET!,
});

const games = await igdb.games
  .select("name", "rating", "cover.image_id", "platforms.name", "genres")
  .where((g) =>
    g.rating.gte(80).and(g.rating_count.gte(20), g.platforms.any(Platform.PlayStation5, Platform.NintendoSwitch)),
  )
  .sort("rating", "desc")
  .limit(10);
// {
//   id: number;
//   name?: string;
//   rating?: number;
//   cover?: { id: number; image_id?: string };
//   platforms?: { id: number; name?: string }[];
//   genres?: number[];          // not expanded: ids
// }[]
```

[Getting started](https://igdb-kit.7ibo.dev) goes from the key to this answer, step by step. Queries are immutable and awaitable, and every endpoint is on the client: `igdb.games`, `igdb.platforms`, `igdb.release_dates`… Each field only offers the operators that fit its type. See [Queries](https://igdb-kit.7ibo.dev/guides/queries).

## A quick tour

**Find games** by text in any language, by store id, or by a store title without an id ([Finding games](https://igdb-kit.7ibo.dev/guides/finding-games)):

```ts
import { ExternalGameSource } from "igdb-kit";

await igdb.searchAll("ウィッチャー");             // The Witcher 3, found by its Japanese title
await igdb.games.select("name").findByExternalIds(ExternalGameSource.Steam, ["292030"]); // Map { "292030" => game }
await igdb.games.select("name").match({ name: "DARK SOULS™ III", platforms: ["PS4"], year: 2016 }); // [{ game, score: 1 }, ...]
```

**Read what is linked to a game**: editions, DLCs, bundles, series, a company's catalog, or any rows that point to games ([Linked data](https://igdb-kit.7ibo.dev/guides/linked-data)):

```ts
const family = await igdb.games.select("name").family(1942); // { editions, children, bundles, series, parent }
const timeToBeat = await igdb.game_time_to_beats.select("normally").findByGames([1942, 1020]); // Map by game id
```

**Rank and list games** by popularity or release date ([Popularity](https://igdb-kit.7ibo.dev/guides/popularity), [Release calendar](https://igdb-kit.7ibo.dev/guides/releases)):

```ts
import { PopularityType } from "igdb-kit";

const trending = await igdb.games.select("name").limit(20).popular(PopularityType.IGDBPlaying);
const october = await igdb.games.select("name").releases({ from: "2026-10-01", to: "2026-11-01" });
```

**Show a game in the visitor's language** with functions that send no request: title, release date, age rating, store links, and IGDB's labels in 9 languages ([A game page](https://igdb-kit.7ibo.dev/guides/display), [Languages](https://igdb-kit.7ibo.dev/guides/languages)):

```ts
import { formatReleaseDate, localizedName, localizedNameFields, releaseDate, releaseDateFields } from "igdb-kit/game";
import { createLabels } from "igdb-kit/i18n";
import { fr } from "igdb-kit/i18n/fr";

const game = await igdb.games
  .select("genres", ...localizedNameFields(), ...releaseDateFields()) // the fields they read
  .findByIdOrThrow(1942);

localizedName(game, "ja-JP")?.name;                           // "ウィッチャー3 ワイルドハント"
const release = releaseDate(game, { locale: "fr-FR" });
if (release) formatReleaseDate(release, { locale: "fr-FR" });   // "19 mai 2015"
const { label } = createLabels([fr]);
game.genres?.map((genre) => label("genres", genre, "fr"));    // ["Jeu de rôle (RPG)", "Aventure"]
```

**Keep a local copy** up to date with `sync()`, webhooks and `removed()`, and generate its tables from `igdb-kit/schema` ([Local copy](https://igdb-kit.7ibo.dev/guides/local-copy)).

**Run it on servers**: `batch()`, a cache, typed errors ([Limits, errors and cache](https://igdb-kit.7ibo.dev/guides/client)), Redis to share the token and the rate limit across processes, and a proxy for the browser ([In production](https://igdb-kit.7ibo.dev/guides/production)).

**Give it to an assistant**: `npx igdb-kit mcp` is an MCP server with your Twitch key, for Claude Code, Claude Desktop or Cursor ([With an AI](https://igdb-kit.7ibo.dev/guides/mcp)).

## Documentation

On the web at [igdb-kit.7ibo.dev](https://igdb-kit.7ibo.dev), for the version on npm; its header also leads to the docs of recent versions. The package holds the same guides in `docs/`, for the version you installed.

| Page | Covers |
|---|---|
| [Getting started](https://igdb-kit.7ibo.dev) | Install, the first query and its answer, and where to go next |
| [igdb-kit, fetch and the other clients](https://igdb-kit.7ibo.dev/guides/compared) | The same needs with igdb-kit, `fetch` and IGDB's own client, run on IGDB and counted; the other packages, and when `fetch` is enough |
| [TypeScript](https://igdb-kit.7ibo.dev/guides/typescript) | The type of an answer, and thirteen mistakes with what your editor says and what IGDB answers |
| [Next.js](https://igdb-kit.7ibo.dev/guides/nextjs) | A page for each game: the key, one client, a cache of a day, the cover |
| [Frameworks](https://igdb-kit.7ibo.dev/guides/frameworks) | A page for a game in Nuxt, SvelteKit, Astro, React Router, Hono, Express, Cloudflare Workers and React with Vite: where the key goes, and the file that asks |
| [The raw API](https://igdb-kit.7ibo.dev/guides/raw-api) | IGDB without igdb-kit, in any language: key, token, queries, images, limits and errors, with curl and Python |
| [Apicalypse](https://igdb-kit.7ibo.dev/guides/apicalypse) | The language of IGDB's queries: its parts and its filters, beside igdb-kit's |
| [With an AI](https://igdb-kit.7ibo.dev/guides/mcp) | A line for `AGENTS.md`, the docs in Markdown, and `npx igdb-kit mcp`, IGDB's data for an assistant |
| [A game page](https://igdb-kit.7ibo.dev/guides/display) | One query and the functions of `igdb-kit/game`: the date, studios, stores, score, images and logo to show |
| [Finding games](https://igdb-kit.7ibo.dev/guides/finding-games) | A search box with `searchAll()`, ids from a store with `findByExternalIds()`, a title alone with `match()` |
| [PlayStation ids](https://igdb-kit.7ibo.dev/guides/playstation) | From a concept or a title id (PPSA, CUSA) to the game |
| [Release calendar](https://igdb-kit.7ibo.dev/guides/releases) | A page for each month with `releases()`, and which dates count |
| [Popularity](https://igdb-kit.7ibo.dev/guides/popularity) | `popular()`, `weightedPopular()`, `popularitySnapshot()`, `rankChanges()` |
| [Languages](https://igdb-kit.7ibo.dev/guides/languages) | Everything that follows a locale, `resolveLocale()`, translated labels in `igdb-kit/i18n` |
| [Queries](https://igdb-kit.7ibo.dev/guides/queries) | Selecting fields, filters, relations by name, the ids of fixed values, dates, reading and paging results |
| [Linked data](https://igdb-kit.7ibo.dev/guides/linked-data) | `findByGames()`, `findBy()`, `family()`, `series()`, `catalog()`, views, `expand()`, reusable selections |
| [Local copy](https://igdb-kit.7ibo.dev/guides/local-copy) | `sync()`, webhooks, `removed()`, `igdb-kit/schema` |
| [Limits, errors and cache](https://igdb-kit.7ibo.dev/guides/client) | What IGDB allows and how igdb-kit keeps to it, `batch()`, `cache()`, each error and its cause |
| [In production](https://igdb-kit.7ibo.dev/guides/production) | Several servers with Redis, serverless functions, a proxy for the browser, logs and alerts |
| [Moving to igdb-kit](https://igdb-kit.7ibo.dev/guides/migrating) | From fetch, igdb-api-node or apicalypse, one query at a time; steps for an AI assistant doing the move |
| [Conventions](https://igdb-kit.7ibo.dev/guides/conventions) | The naming, laziness, options, dates and missing values rules the whole API follows |
| [API reference](https://igdb-kit.7ibo.dev/reference) | All 91 endpoints, each with its fields, their types and queries to run in the page |
| [Enums](https://igdb-kit.7ibo.dev/reference/enums) | The enums igdb-kit has for IGDB's fixed values, such as `Platform` or `Genre`, each leading to its values and their ids |
| [Functions](https://igdb-kit.7ibo.dev/functions) | Every function in a line, by what it is for |
| [igdb.md](https://igdb-kit.7ibo.dev/igdb.md) | IGDB's API in one file, for an assistant or another language: each endpoint with its fields, the ids of the fixed values |
| [llms.txt](https://igdb-kit.7ibo.dev/llms.txt) | Where an assistant starts: the rules to know first, ten common tasks, and these pages |

## Entry points

| Import | Contents |
|---|---|
| `igdb-kit` | `createIGDB()`, queries, filters, generated types and ids, `imageUrl()`, errors |
| `igdb-kit/game` | Functions that turn a query result into what a page shows, with no request |
| `igdb-kit/i18n` | `createLabels()`; the languages are in `igdb-kit/i18n/fr`, `/de`, `/es`, `/pt-BR`, `/pl`, `/ru`, `/ja` and `/zh-CN` |
| `igdb-kit/schema` | Every endpoint's fields as data, and the JSON Schema of a row |
| `igdb-kit/proxy` | `igdbProxy()`, to query IGDB from the browser through your server |
| `igdb-kit/browser` | `createIGDB()` for a page that goes through this proxy: it starts with less code |
| `igdb-kit/redis` | A token store, a rate limiter and a cache shared through Redis |
| `igdb-kit/webhooks` | `webhookHandler()`, `webhookRouter()` and `parseWebhook()` |
| `igdb-kit/mcp` | `createMcpServer()` and `serveLines()`, the server `npx igdb-kit mcp` runs |

## Compatibility

Node.js 20 or later, Bun and Cloudflare Workers; browsers through `igdb-kit/proxy`, from Chrome 116, Firefox 124 and Safari 17.4. ESM and CommonJS. Types are tested on TypeScript 5.9, 6.0 and 7.0.

## IGDB's terms

igdb-kit is not made or endorsed by IGDB or Twitch. It calls the API with your own Twitch key, so your use of it falls under the [Twitch Developer Services Agreement](https://legal.twitch.com/legal/developer-agreement/) and IGDB's rules in its [API docs](https://api-docs.igdb.com/#getting-started). The API is free; a commercial project first asks partner@igdb.com for a partnership, and tells its users that the data comes from IGDB.com. IGDB allows storing the data and serving it to your users ([Business FAQ](https://api-docs.igdb.com/#business-related-faq)).

Within one process, the client stays inside the [rate limits](https://api-docs.igdb.com/#rate-limits) by default: 4 requests per second and 8 open at once, with at most 10 queries per multiquery. Across processes, serverless instances or requests of a Cloudflare Worker that share a client id, share the limiter through `igdb-kit/redis`.

The types are generated from `igdbapi.proto`, which IGDB publishes for generating wrappers. The MIT license covers igdb-kit's code and its own texts (the descriptions IGDB's docs leave empty, the translations). The field descriptions taken from IGDB's docs and the names of its reference tables, which the package includes, remain IGDB's and are not under this license ([NOTICE](https://github.com/7IBO/igdb-kit/blob/main/packages/igdb-kit/NOTICE)).

## Changelog

What changed in each version is in the [changelog](https://igdb-kit.7ibo.dev/changelog), also published as [GitHub releases](https://github.com/7IBO/igdb-kit/releases). To work on igdb-kit itself, see [CONTRIBUTING.md](https://github.com/7IBO/igdb-kit/blob/main/CONTRIBUTING.md).
