# Guides

## Start

- [Getting started](/): install, the first query and its answer, where to go next
- [TypeScript](/guides/typescript): the type of an answer, and thirteen mistakes with what the editor says and what IGDB answers
- [Next.js](/guides/nextjs): one page per game on the server, asked once a day: the key, the client, the cache, the cover
- [Frameworks](/guides/frameworks): a page for a game in Nuxt, SvelteKit, Astro, React Router, Hono, Express, Cloudflare Workers and React with Vite: where the key goes, and the file that asks IGDB
- [The raw API](/guides/raw-api): IGDB without igdb-kit, from the key to the errors, in any language
- [Apicalypse](/guides/apicalypse): the language of IGDB's queries, its parts and its filters beside igdb-kit's
- [With an AI](/guides/mcp): a line for `AGENTS.md`, the docs in Markdown, and `npx igdb-kit@0.13 mcp`, IGDB's data for an assistant

## Build

- [A game page](/guides/display): one query to a page, with its date, studios, stores, score, images and logo
- [Finding games](/guides/finding-games): a search box, ids from a store, a title alone
- [PlayStation ids](/guides/playstation): from a concept or a title id (PPSA, CUSA) to the game
- [Release calendar](/guides/releases): a page for each month with `releases()`, and which dates count
- [Popularity](/guides/popularity): rankings, and what climbed or fell between two days
- [Languages](/guides/languages): everything that follows a locale, and IGDB's labels in nine languages

## Data

- [Queries](/guides/queries): fields, filters, relations by name, named ids, dates, reading and paging
- [Linked data](/guides/linked-data): what points to a game, families, series, catalogs, reusable selections
- [Local copy](/guides/local-copy): `sync()`, webhooks, deletions, tables from the schema

## Run

- [Limits, errors and cache](/guides/client): what IGDB allows, `batch()`, how to keep an answer, each error and its cause
- [In production](/guides/production): several servers with Redis, serverless, a proxy for the browser, what to watch
- [Moving to igdb-kit](/guides/migrating): from fetch, igdb-api-node or apicalypse, one query at a time, with steps for an assistant doing the move
- [Conventions](/guides/conventions): the rules on names, options, dates and missing values that the whole library follows
