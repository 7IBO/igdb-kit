# igdb-kit and the raw API

What IGDB's API gives you, what you write yourself without igdb-kit, and what igdb-kit does instead. Every line points to the guide that shows it.

- [Requests](#requests): tokens, rate limit, multiqueries, retries, cache
- [Queries and types](#queries-and-types): typed results, typed filters, names instead of ids
- [Reading results](#reading-results): one row, a count, a total, every row
- [Finding games](#finding-games): by text in any language, by store id, by store title
- [Linked data](#linked-data): editions, DLCs, series, a company's catalog
- [Ranking and calendars](#ranking-and-calendars): popularity, releases
- [Showing a game](#showing-a-game): dates, companies, stores, images, languages
- [Keeping a copy](#keeping-a-copy): sync, webhooks, removed rows
- [Tools](#tools): MCP server, llms.txt

## Requests

| You need | With the raw API | With igdb-kit |
|---|---|---|
| A token | POST to Twitch with your client id and secret, store the token, renew it before it expires, retry on 401 | `createIGDB({ clientId, clientSecret })`; the token is fetched and renewed for you ([Client](client.md)) |
| The rate limit | IGDB allows 4 requests a second and 8 open at once, answers 429 above, with no `Retry-After` | A shared limiter at 4 a second and 8 open, that backs off after a 429; Redis shares it across processes ([Client](client.md)) |
| Fewer requests | Write a multiquery by hand (10 blocks at most), split it, read each block's result by name | Queries sent in the same tick are grouped into multiqueries automatically ([Client](client.md)) |
| Retries | Detect timeouts and 5xx, retry with backoff, never retry a refused body | Retries with backoff, typed errors (`RateLimitError`, `PayloadTooLargeError`, `QueryTimeoutError`...) ([Client](client.md)) |
| A cache | Build a key from the body, store the rows, expire them | `cache` option, memory or Redis, reference tables cached for a day ([Client](client.md)) |
| The browser | Never ship the client secret; write a server route | `igdb-kit/proxy`: a server route the browser client talks to ([Client](client.md)) |

## Queries and types

| You need | With the raw API | With igdb-kit |
|---|---|---|
| Know what comes back | Write the type of every response by hand, and keep it in step with `fields` | The result type is inferred from the fields you select, nested relations included ([Queries](queries.md#types)) |
| Avoid wrong fields | A typo in `fields` or `where` comes back as an error, or as an empty result | Field paths are checked at compile time, and again before the request leaves ([Queries](queries.md#selecting-fields)) |
| Write filters | Write Apicalypse strings: `platforms = (167,48) & rating >= 80` | `g.platforms.any(Platform.PlayStation5).and(g.rating.gte(80))`; each field offers only the operators of its type ([Queries](queries.md#filtering)) |
| Filter by name | Look the id up first, then filter on it | `g.franchises.named("The Witcher")`, `developedBy("CD Projekt RED")`, or a name a user typed (`g.genres.named("RPG")`); for a table with constants, the constant needs no lookup ([Queries](queries.md#relations-by-name)) |
| Readable ids | `game_type = 0`, `platforms = 48` | `GameType.MainGame`, `Platform.PlayStation5`, and 32 other tables of named ids ([Queries](queries.md#reference-ids)) |
| Dates | Unix seconds; a `Date.now()` in milliseconds silently matches nothing | A `Date`, `"2026-01-01"` or seconds; milliseconds throw ([Queries](queries.md#dates)) |
| Replaced fields | `where category = 0` still runs and matches nothing | Fields IGDB stopped filling are left out of the types, and throw with their replacement ([Queries](queries.md#replaced-fields-and-slow-filters)) |
| Common game filters | Combine `game_type`, `version_parent`, `themes`, `game_status`, `release_dates`... yourself | `mainGames()`, `releasedIn()`, `supportsLanguage()`, `playableTogether()` ([Queries](queries.md#named-filters-on-games)) |

## Reading results

| You need | With the raw API | With igdb-kit |
|---|---|---|
| One row | `limit 1;`, then take `[0]` | `first()`, `findById()`: the row or `null` ([Queries](queries.md#reading-results)) |
| A count | POST to `/games/count`, read `{ count }` | `count()`: a number |
| A page and its total | Read the `x-count` header beside the rows | `withCount()`: `{ data, total, offset, limit, hasMore }`, one request |
| Every row | Page by offset, which gets slower and can skip rows when data changes | `iterate()`: an id cursor, pages sized to stay under IGDB's 10 MB cap |
| Many ids | Split into lists of 500, send, put the rows back in order | `findByIds(ids)`: batched, in the order given |

## Finding games

| You need | With the raw API | With igdb-kit |
|---|---|---|
| Search by text | `search` returns the most recently indexed first: for "zelda", 4 in 10 game matches are mods | `searchAll()` leaves out mods, DLCs and editions, ranks exact names first ([Finding games](finding-games.md#by-text-searchall)) |
| Titles in other languages | IGDB's index found 26 of 67 localized titles tested | `searchAll()` also reads alternative and localized titles: 56 of 67 ([Finding games](finding-games.md#titles-in-other-languages)) |
| A Steam or GOG library | Query `external_games` by source and uid, then the games | `findByExternalIds(ExternalGameSource.Steam, ids)`: a `Map` by store id ([Finding games](finding-games.md#by-store-id-findbyexternalids)) |
| A store title without an id | Search, then compare titles, platforms and years yourself | `games.match({ name, platforms, year })`: candidates with a score ([Finding games](finding-games.md#by-title-gamesmatch)) |
| Duplicate games | Not in the API | `duplicateCandidates()` ([Finding games](finding-games.md#duplicate-games-duplicatecandidates)) |

## Linked data

| You need | With the raw API | With igdb-kit |
|---|---|---|
| A game's editions, DLCs, bundles, series | Six queries on `version_parent`, `parent_game`, `bundles`, `collections`... and their merge | `family(id)`: one multiquery ([Linked data](linked-data.md#related-games-family-series-catalog)) |
| A series | Read `collections`, sub-series and memberships | `series(id, { subseries: true })` |
| A company's games | Filter on `involved_companies.company.name`: 1 to 3 seconds for a small studio, a timeout after 27 for Nintendo or Ubisoft | `catalog(id)`: 0.2 second for a small studio, 2 for Nintendo's 3,000 games, each with its roles |
| Rows of several games | One query per game, or a filter per table | `findByGames(ids)`: a `Map` by game ([Linked data](linked-data.md#rows-that-point-to-games-findbygames-and-findby)) |
| A whole page in one call | Several queries, assembled by hand | Views: a game and its linked rows, typed ([Linked data](linked-data.md#views)) |

## Ranking and calendars

| You need | With the raw API | With igdb-kit |
|---|---|---|
| Popular games | Read `popularity_primitives` by type, then the games | `popular(PopularityType.IGDBPlaying)`, `weightedPopular()`, `rankChanges()` ([Popularity](popularity.md)) |
| A release calendar | Read `release_dates`, handle date precision, regions, statuses, duplicates | `releases({ from, to })` ([Release calendar](releases.md)) |

## Showing a game

| You need | With the raw API | With igdb-kit |
|---|---|---|
| A release date to show | Pick the right `release_dates` row, read its precision (year, quarter, month) | Date helpers that follow the user's locale, with no request ([Displaying a game](display.md)) |
| Developers and publishers | Read `involved_companies` and its flags | Company helpers ([Displaying a game](display.md)) |
| Store links | Read `websites` and `external_games`, map their types | Store helpers ([Displaying a game](display.md)) |
| Images | Build `images.igdb.com/.../t_cover_big/<id>.jpg` | Image URL helpers, the hero image and the logo ([Displaying a game](display.md)) |
| The user's language | Read `game_localizations`, `alternative_names`, translate labels yourself | Localized names and IGDB's labels in 9 languages (`igdb-kit/i18n`) ([Languages](languages.md)) |

## Keeping a copy

| You need | With the raw API | With igdb-kit |
|---|---|---|
| A local copy up to date | Page by `updated_at` on every table, handle tables without it | `sync()` ([Keeping a local copy](local-copy.md)) |
| Changes as they happen | Register webhooks, check their secret, parse each payload | `igdb-kit/webhooks` |
| Deleted rows | Not in the API's rows | `removed()` |
| Your tables | Write them from the API's docs | `igdb-kit/schema` |

## Tools

| You need | With the raw API | With igdb-kit |
|---|---|---|
| IGDB in an assistant | Not provided | `npx igdb-kit mcp`, for Claude Code, Claude Desktop or Cursor ([MCP server](mcp.md)) |
| Docs an assistant can read | api-docs.igdb.com | `llms.txt` and these guides, shipped in the package |
| The raw API when you need it | | `igdb.raw(path, body)` sends an Apicalypse body as it is ([Queries](queries.md#reading-results)) |
