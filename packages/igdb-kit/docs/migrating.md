# Moving to igdb-kit

How to move code that calls IGDB to igdb-kit, from `fetch`, from `igdb-api-node` or `apicalypse`, or from a client of your own. Each step can be done alone: igdb-kit sends any Apicalypse string as it is, so the code moves one query at a time. The last section is written for an AI assistant doing the move.

- [The client](#the-client): credentials, the token, the rate limit
- [A query at a time](#a-query-at-a-time): keep the Apicalypse first, then type it
- [From fetch](#from-fetch)
- [From igdb-api-node and apicalypse](#from-igdb-api-node-and-apicalypse)
- [What changes in the results](#what-changes-in-the-results)
- [What to delete afterwards](#what-to-delete-afterwards)
- [For an AI assistant](#for-an-ai-assistant)

## The client

One client for the whole app, made once. It takes the Twitch application's id and secret, not a token: it gets the token, renews it before it expires, and keeps IGDB's limit of 4 requests a second and 8 at once.

```ts
import { createIGDB } from "igdb-kit";

export const igdb = createIGDB({
  clientId: process.env.TWITCH_CLIENT_ID!,
  clientSecret: process.env.TWITCH_CLIENT_SECRET!,
});
```

Code that fetched `id.twitch.tv/oauth2/token`, stored the token and retried on 401 goes away. Several processes or a serverless app share the token, the limit and the cache through Redis ([In production](production.md#several-servers)).

## A query at a time

First step: the same Apicalypse, sent by igdb-kit. The answer is the same JSON.

```ts
// Before: the body as you wrote it
const games = await igdb.raw("games", "fields name,rating; where rating >= 90; sort rating desc; limit 10;");

// The total IGDB sends in its x-count header
const { data, total } = await igdb.raw("games", "fields name; where rating >= 90; limit 10;", { withCount: true });
```

Second step: the query written with igdb-kit, which types its result from the fields selected and checks every field and operator. `where()` still takes a string, so a filter can wait.

```ts
const games = await igdb.games
  .select("name", "rating")
  .where("rating >= 90") // a string is sent as written, not checked
  .sort("rating", "desc")
  .limit(10);
```

Third step: the filter typed, with constants for reference tables and dates as text.

```ts
import { and, Platform } from "igdb-kit";

const games = await igdb.games
  .select("name", "rating")
  .where((g) => and(g.rating.gte(90), g.platforms.any(Platform.PlayStation5), g.first_release_date.gte("2024-01-01")))
  .sort("rating", "desc")
  .limit(10);
```

How each part of a body is written ([Queries](queries.md)):

| Apicalypse | igdb-kit |
|---|---|
| `fields name,cover.image_id;` | `.select("name", "cover.image_id")` |
| `fields *; exclude summary;` | `.select("*").exclude("summary")` |
| `where rating >= 90 & rating_count > 20;` | `.where((g) => and(g.rating.gte(90), g.rating_count.gt(20)))` |
| `where a = 1 \| b = 2;` | `.where((g) => or(g.a.eq(1), g.b.eq(2)))` |
| `where platforms = (48,167);` | `g.platforms.any(Platform.PlayStation4, Platform.PlayStation5)` |
| `where platforms = [48,167];` | `g.platforms.all(...)` |
| `where game_type = 0;` | `g.game_type.eq(GameType.MainGame)` |
| `where name ~ *"zelda"*;` | `g.name.contains("zelda")` |
| `where first_release_date >= 1704067200;` | `g.first_release_date.gte("2024-01-01")` |
| `where cover = null;` | `g.cover.isNull()` |
| `search "zelda";` | `.search("zelda")`, or `igdb.searchAll("zelda")` to rank and search other languages ([Finding games](finding-games.md)) |
| `sort rating desc; limit 10; offset 20;` | `.sort("rating", "desc").limit(10).offset(20)` |
| `POST /games/count` | `.count()` |
| the `x-count` header | `.withCount()` |
| `POST /multiquery` | nothing: queries started together are grouped, or `igdb.batch({ ... })` ([Send queries together](client.md#send-queries-together)) |

## From fetch

A typical call, and what replaces each part:

```ts
// Before
const token = await getToken(); // your own cache of id.twitch.tv/oauth2/token
const res = await fetch("https://api.igdb.com/v4/games", {
  method: "POST",
  headers: { "Client-ID": CLIENT_ID, Authorization: `Bearer ${token}` },
  body: `fields name; where id = ${id};`,
});
if (res.status === 429) { /* wait, retry */ }
const [game] = (await res.json()) as Game[];

// After
const game = await igdb.games.select("name").findById(id); // the row, or null
```

- The headers, the token and the 429 handling are the client's.
- A value put into the body by hand (`where id = ${id}`) becomes a typed argument: no quoting, no injection of a name with a quote in it.
- The response type written by hand is inferred from `select()` ([Queries](queries.md#selecting-fields)).
- `res.ok` checks become typed errors: `QueryError`, `RateLimitError`, `NetworkError`... ([Errors](client.md#errors)).

## From igdb-api-node and apicalypse

`igdb-api-node` builds the same Apicalypse with `apicalypse`, and returns the axios response.

| igdb-api-node | igdb-kit |
|---|---|
| `igdb(clientId, accessToken)` | `createIGDB({ clientId, clientSecret })`: the client gets and renews the token |
| `.fields(["name", "rating"])` | `.select("name", "rating")` |
| `.where("rating > 80")` | `.where("rating > 80")`, then `.where((g) => g.rating.gt(80))` |
| `.sort("name", "desc")` | `.sort("name", "desc")` |
| `.search("mario")` | `.search("mario")` |
| `.limit(50).offset(10)` | `.limit(50).offset(10)` |
| `.request("/games")` | the query starts on its endpoint, `igdb.games`, and is awaited |
| `response.data` | the result itself: no `.data` |
| `client.tagNumber(1, 5)` | no helper: filter on the field itself, `g.genres.any(Genre.Shooter)` |

A raw query string passed to `apicalypse(rawQueryString)` goes to `igdb.raw(path, body)` unchanged.

## What changes in the results

Most answers are IGDB's rows as they come. The differences are where igdb-kit returns a value your code would have computed:

| Call | Raw API | igdb-kit |
|---|---|---|
| A list | the rows | the same rows |
| `first()`, `findById()` | a list of one, or `[]` | the row, or `null` |
| `count()` | `{ "count": 1272 }` | `1272` |
| `withCount()` | the rows, and `x-count` in a header | `{ data, total, offset, limit, hasMore }` |
| `findByIds([1942, 1020])` | IGDB's order | the order of the ids given |
| `named("PS5")`, `developedBy()` | two requests to write | one call; a name that matches nothing throws `NotFoundError` with close names |

A field with no value is left out of the row by IGDB, and stays left out: its type is optional (`name?: string`).

## What to delete afterwards

Once every call goes through igdb-kit, these usually have no use left: the token cache and its refresh, a rate limiter or queue, retry and backoff code, response types written by hand, tables of ids (`const PS5 = 167`), the code that splits a long list of ids into pages, and the `x-count` parsing. Look for them by searching the code for `api.igdb.com`, `oauth2/token`, `Client-ID` and `x-count`.

## For an AI assistant

Instructions for an assistant asked to move a codebase to igdb-kit. The guides ship in the package: `node_modules/igdb-kit/llms.txt` lists them.

1. Find every call: search for `api.igdb.com`, `igdb-api-node`, `apicalypse`, `oauth2/token` and `Client-ID`. List them with their file before changing anything.
2. Add one client module (above), reading the two credentials from the environment, and delete the token code only once nothing calls it.
3. Move each call in two commits if the codebase has tests: first `igdb.raw(path, body)` with the same body, which keeps the behaviour; then the typed query. Run the tests between the two.
4. Write a typed query from the body with the table of [A query at a time](#a-query-at-a-time). Use a constant for a reference table (`Platform`, `GameType`, `Genre`...: the 34 tables of [Reference ids](queries.md#by-name)) and `named()` only for a name the code does not know in advance or a table without constants.
5. Keep what each call returns to its callers: `first()` and `findById()` return the row instead of a list of one, `count()` a number. Change the callers, or keep the old shape at the call site.
6. A field that does not compile was probably replaced by IGDB (`category`, `region`): the error names its replacement ([Replaced fields](raw-api.md#replaced-fields)). Do not silence it with a string `where()`.
7. Leave the requests a feature needs to igdb-kit's own calls where one exists: `searchAll()`, `findByExternalIds()`, `match()`, `family()`, `popular()`, `releases()` ([igdb-kit and the raw API](compared.md) lists them).
8. Run the type check, the tests, then one real query per moved call with the app's credentials.
