# igdb-kit and the raw API

You can call IGDB without igdb-kit, from any language: [The raw API](raw-api.md) shows how. For one or two queries that never change, it is enough. An app ends up writing what follows.

## Requests

| You need | Raw API | igdb-kit |
|---|---|---|
| A token | Ask Twitch, keep it two months, ask again after a 401 | Done |
| 4 requests a second at most | A queue, and a wait after a 429 | Done, and shared by several servers [with Redis](production.md#several-servers) |
| Fewer requests | A multiquery written by hand | [Queries started together](client.md#send-queries-together) leave together |
| A second try | Tell a timeout from a refusal, then wait longer each time | Done for 30 seconds, then [an error with a name](client.md#errors) |
| The same answer twice | A cache of your own | [A cache](client.md#keep-an-answer), in memory or in Redis |
| Data in the browser | A route of your server, since the key is secret | [`igdb-kit/proxy`](production.md#from-the-browser) |

## Queries

| You need | Raw API | igdb-kit |
|---|---|---|
| The type of an answer | Written by hand, for each query | Read from [the fields you select](queries.md#selecting-fields) |
| No mistake in a field's name | An error, once the query runs | It does not compile |
| A filter | `name ~ *"zelda"*` | `g.name.contains("zelda")` |
| An id: PlayStation 5 is 167 | Look for it in `platforms`, and copy it | [34 enums](queries.md#by-name), such as `Platform` |
| A name: “The Witcher” | A first request, for its id | `g.franchises.named("The Witcher")` |
| A date | A number of seconds | [`"2026-01-01"`](queries.md#dates), or a `Date` |
| A field that IGDB replaced | `category = 0` gives nothing, and no error | It does not compile: [the list of replaced fields](raw-api.md#replaced-fields) gives the new one |
| Games without DLCs, mods and editions | Conditions on `game_type`, `version_parent`, `themes` and `game_status` | [`g.mainGames()`](queries.md#filters-made-for-games) |
| A page and the total | Read the `x-count` header | [`withCount()`](queries.md#reading-results) |
| Every row | Pages, and an id to start each one from | [`iterate()`](queries.md#reading-results) |

## Games

| You need | Raw API | igdb-kit |
|---|---|---|
| A search box | For “zelda”, 4 games in 10 are mods | [`searchAll()`](finding-games.md#a-search-box): no mods, and titles in other languages |
| The games of a Steam library | A query on `external_games`, 500 ids at a time | [`findByExternalIds()`](finding-games.md#ids-from-a-store) |
| A game from its title in a store | Search, then compare the titles | [`match()`](finding-games.md#a-title-alone), with a score |
| Its DLCs, editions and series | Six queries | [`family()`](linked-data.md#dlcs-editions-and-series), in one request |
| The games of a studio | Look for its id, then read pages of 500 | [`catalog()`](linked-data.md#the-games-of-a-series-or-a-studio): all of them in one call, each with the studio's role |
| The most played | Read the scores, then the games | [`popular()`](popularity.md) |
| A release calendar | Several dates for each game, to put in order | [`releases()`](releases.md), one line for a game |
| A date, a studio or a store to show | Pick the right rows, and name their values | [The functions of a game page](display.md) |
| Another language than English | Your own translations | [Nine languages](languages.md) |
| A copy in your database | Read what changed, look for what was deleted | [`sync()`](local-copy.md), then `removed()` |
| IGDB in an AI assistant | IGDB's own server, in beta | [`npx igdb-kit mcp`](mcp.md) |

## What it asks of you

- **To install**: Node.js 20 or later, Bun or Cloudflare Workers. No other package comes with it, and its license is MIT.
- **To load**: 36 KB compressed, on your server. In a browser, `imageUrl()` alone takes less than 1 KB, and all the functions of [A game page](display.md) 15 KB.
- **To leave**: `toApicalypse()` gives the text of a query, for the raw API. Only replace a name given to `named()`, `developedBy()` or `publishedBy()` by its id: IGDB is slow to filter on a name. `igdb.raw()` does the reverse, and sends yours as it is.

## Next

- [Getting started](getting-started.md): a first query
- [Moving to igdb-kit](migrating.md): from `fetch` or another client, one query at a time
- [The raw API](raw-api.md): to call IGDB yourself
