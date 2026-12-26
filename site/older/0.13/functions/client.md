# Client

`createIGDB()` gives the client: a query for each endpoint (`igdb.games`, `igdb.platforms`) and the methods below. Imported from `igdb-kit`.

In the guides: [Limits, errors and cache](/guides/client) and [What to watch](/guides/production#what-to-watch).

## createIGDB()

```ts
createIGDB(options)
```

Creates the client.

```ts
const igdb = createIGDB({
  clientId: process.env.TWITCH_CLIENT_ID!,
  clientSecret: process.env.TWITCH_CLIENT_SECRET!,
});
await igdb.games.select("name").findById(1942);
// { id: 1942, name: "The Witcher 3: Wild Hunt" }
```

It has a query for each of IGDB's endpoints (`igdb.games`, `igdb.platforms`…), `batch()`, `searchAll()`, `defineView()` and `webhooks`. It asks Twitch for the token and renews it, stays under IGDB's rate limit, retries what can be, and groups the queries sent together.

| Option | Type | |
|---|---|---|
| `clientId` | `string` | Your Twitch application's client id. |
| `clientSecret?` | `string` | Its client secret, which gets the token and renews it. On a server only. |
| `proxyUrl?` | `string` | In a browser, instead of `clientId` and `clientSecret`: the URL of your proxy, made with `igdbProxy()`, absolute or relative to the page (`/api/igdb`). |
| `cache?` | `{ get(), set() }` | Where the answers of `cache()` are kept. Default: in memory, per client. `redisCache()` from `igdb-kit/redis` shares them between processes. A store that fails, takes more than a second to read or holds something unreadable never fails a query. |
| `cacheTtlMs?` | `number` | Caches every query for this long, unless it calls `cache(false)`. Default: only the queries that call `cache()`. |
| `hooks?` | `{ onRequest, onRetry, onRateLimited, onAuthError, onTokenRefresh }` | Functions called as requests go, for logs, metrics and alerts: `onRequest`, `onRetry`, `onRateLimited`, `onAuthError` and `onTokenRefresh`. |
| `tokenStore?` | `{ get(), set(), delete(), lock() }` | Where the token is kept. Default: in memory. `redisTokenStore()` from `igdb-kit/redis` shares one between processes. The token is asked once for all the requests that wait for it, and renewed before it expires or after a 401, whose request is then sent again once. |
| `limiter?` | `{ acquire(), reportRateLimited() } \| { requestsPerSecond, maxConcurrent, maxQueueSize, rateLimitPauseMs, recoveryStepMs, now }` | Keeps the requests under IGDB's limits: 4 per second, 8 at once. Default: one limiter for all the clients of the process with the same client id (or proxy URL), and one per client on Cloudflare Workers. Pass options to change its numbers, or `redisLimiter()` from `igdb-kit/redis` to share it between processes: on Workers, create it inside the request. |
| `labels?` | `{ locale, labels, descriptions }[]` | Dictionaries of `igdb-kit/i18n` whose words `named()` then knows too: with `labels: [fr]`, `g.genres.named("Jeu de rôle")` filters on the RPG genre, with no request more. IGDB's English names match without them: `en` adds the spellings igdb-kit fixes. |
| `accessToken?` | `string` | A token you manage yourself, instead of `clientSecret`. Never renewed. |
| `baseUrl?` | `string` | IGDB's address. Default `https://api.igdb.com/v4`. |
| `dangerouslyAllowBrowser?` | `boolean` | Allow running in a browser. Your client secret would be exposed: use `proxyUrl` instead. |
| `retryTimeoutMs?` | `number` | How long a request is retried after a 429, a 5xx or a network error, counted from its first failure; time waiting for a token or a request slot does not count. Default 30 s. |
| `attemptTimeoutMs?` | `number` | Timeout of one HTTP attempt, reading the response included. Default 45 s: IGDB gives up on a query after 29 s, and a large response takes time to download. When nothing answers at all, a request then fails after about 90 s, and a page of 500 rows after about 4 minutes. |
| `fetch?` | `{ fetch(input: string \| URL \| Request, init?: RequestInit): Promise<Response> }["fetch"]` | The `fetch` to send requests with, or a function called like it. Default: the global one. It asks for the token too: in Next.js, one that calls the global `fetch` leaves it in `.next/cache`. |
| `autoBatch?` | `boolean` | Groups the queries started at the same time into multiqueries, 10 at most in each. Default true. A query IGDB refuses fails alone: its batch is cut to find it. Identical queries in flight are sent once. `search()` and `withCount()` always go alone. |
| `batchWindowMs?` | `number` | How long to wait for more queries before sending a batch. Default 2 ms. |
| `maxBatchBytes?` | `number` | Target size of one multiquery response, and of the pages `findByIds()`, `iterate()` and `sync()` read. Default 4 MB, as IGDB rejects responses above 10 MB (413) after seconds spent building them. A game with its media, companies, release dates and websites weighs about 20 KB: a page holds about 200 of them. |
| `maxBodyBytes?` | `number` | Largest multiquery body, in bytes: a batch is cut before it. Default 32,000, IGDB's limit, or 16,384 through `proxyUrl`, the default `maxBodyBytes` of `igdbProxy` (raise both together). |
| `multiquery?` | `boolean` | Send queries together as multiqueries, automatically or through `batch()`. Default true. `false` sends every query alone, for a proxy made with `igdbProxy({ multiquery: false })`; without it, the client does so after the proxy's first refusal. |

The functions of `hooks`, each with what it is called with:

| Function | Type | |
|---|---|---|
| `onRequest?` | `{ path, method, status, durationMs, bytes, attempt, blocks, cached }` | A request ended, with a response or an error, or a response came from the cache: for logs and metrics. Called once per try, `attempt` counting them from 1. `status` is 0 when no answer came, and `blocks` is the number of queries in a multiquery. An error thrown here is ignored. |
| `onRetry?` | `{ path, attempt, delayMs, reason }` | A request is about to be retried after a 429, a 5xx or a network error. Also called with the path `oauth2/token` when renewing the token ahead of its expiry failed, in the last 5% of its life (about 3 days): the token still works, and the renewal is tried again after 1 minute, then 2, 4 and so on up to 30. |
| `onRateLimited?` | `{ path }` | IGDB answered 429. |
| `onAuthError?` | `{ path, error, expiresAt }` | The credentials were refused, which no retry fixes: the one to alert on. Twitch refused the client id or secret, or IGDB answered 401, or 403 for another reason than the tier or the query (a token refused after its renewal, a fixed `accessToken`, a proxy's own credentials). `expiresAt` says when requests start to fail, as long as the token in use still works, and is `null` when they fail now. Called once per token request Twitch refuses, in each process, and once per request IGDB refuses, until the credentials are fixed: group the alerts. Through a proxy, alert from the server, since each visitor's browser hears it too. What it throws or rejects is ignored. |
| `onTokenRefresh?` | `{ expiresAt }` | The client got a new token, which expires at `expiresAt`, in milliseconds. |

## batch()

```ts
batch(queries, { signal?, priority? })
```

Runs several queries, views and tasks together, and returns each result under its key with its own type.

```ts
const { game, total } = await igdb.batch({
  game: igdb.games.select("name").findById(1942),
  total: igdb.games.where((g) => g.rating.gte(90)).count(),
});
game; // { id: 1942, name: "The Witcher 3: Wild Hunt" }
total; // over 1,200
```

Requests sent at the same time go as few multiqueries as possible, 10 queries in each: single
queries take one, and tasks such as `findByIds()` or `popular()` share theirs. It works even
when `autoBatch` is off. When `multiquery` is false, or a proxy refused a multiquery, every
query goes alone.

`signal` and `priority` are those of `execute()`.

## searchAll()

```ts
searchAll(term: string, options?)
```

Searches games, characters, collections, platforms and themes at once, and returns typed hits, told apart by `kind`.

```ts
const hits = await igdb.searchAll("zelda", {
  limit: 5,
  select: { game: ["cover.image_id"] },
});
hits[0];
// { kind: "character", id: 14390, name: "Zelda", matched: "name", character: { … } }
```

Hits are ranked by how well their name matches, where IGDB returns the rows added last first.
Mods, DLCs and editions are left out of the games by default, expansions stay. Case, accents and
punctuation do not count; the voicing marks of kana do.

| Option | Type | |
|---|---|---|
| `kinds?` | `("game" \| "character" \| "collection" \| "platform" \| "theme")[]` | Kinds to return. Default: all of them. IGDB's search has no company: filter `companies` by name. |
| `limit?` | `number` | Number of hits, 1 to 500. Default 10. |
| `gameTypes?` | `number \| number[] \| "all"` | Game types to keep, one id or several, or `"all"`. Default `MAIN_GAME_TYPES`, which leaves out mods, DLCs and the like, and keeps expansions. Fan games are main games in IGDB and cannot be told apart. |
| `includeEditions?` | `boolean` | Also keep editions of a game (`version_parent` set, such as a "Complete Edition"). Default false. |
| `where?` | `{ game? }` | Filters the games, on paths relative to the game, as in `select`: `{ game: (g) => g.platforms.named("Switch") }`. The filters made for games, such as `mainGames()`, are not available here. Under a search, IGDB leaves out the rows where the field of a `ne()` or `notIn()` is empty, and most games have no status: write `or(g.game_status.isNull(), g.game_status.ne(GameStatus.Cancelled))`. |
| `order?` | `"relevance" \| "igdb"` | `relevance` (default) reads every match, up to `maxRows`, and ranks it: exact name, then names starting with the term, names containing its words, alternative names; ties go to the games with the most ratings. `igdb` keeps IGDB's order, in one request: the rows added last first (last week's mods before the original), or its own text score once the games are filtered. It can return fewer than `limit` hits, as IGDB still lists rows it deleted. |
| `maxRows?` | `number` | With `relevance`, read at most this many matches, 500 per request. Default 2000. |
| `alternativeTitles?` | `boolean \| "auto"` | Also finds games by their alternative and localized titles, such as "Wiedźmin 3" or "ウィッチャー", which IGDB's search often misses. One more request. `"auto"` (default) sends it when the term has letters of another script than Latin, or when fewer than `limit` hits match by name; `true` always, `false` never. Only with `relevance` and the `game` kind; accents must be exact. |
| `select?` | `{ game?, character?, collection?, platform?, theme? }` | Fields to return for each kind, as paths relative to it: `{ game: ["name", "cover.image_id"] }`. |

**Returns** `SearchHit[]`:

| Key | Type | |
|---|---|---|
| `kind` |  | What was found; its row is under the same name: `hit.game`. |
| `id` | `number` | Id of the game, character, collection, platform or theme. |
| `name` | `string` | Its display name ("Final Fantasy VII", where IGDB's search index has "Final Fantasy 7"). |
| `alternative_name?` | `string` | The alternative names IGDB matched against, joined with spaces into one string ("Geralt Gwynbleidd Butcher of Blaviken White Wolf"), or the one alternative or localized title of a game found by `alternativeTitles` ("Wiedźmin 3: Dziki Gon"). Missing when there are none. |
| `matched` | `"name" \| "alternative_name"` | Whether the term was found in the name or only in the alternative names. |

One request on `search` per 500 matches, and one more for the titles in other languages; never
batched. An empty term gives `[]` without a request.

## expand()

```ts
expand(rows, key, target)
```

Replaces the ids under `key` in each row by the rows `target` returns, in one batched call.

```ts
// From your own database:
const rows = [{ title: "The Witcher 3", platforms: [48, 6] }];
const [witcher] = await igdb.expand(
  rows,
  "platforms",
  igdb.platforms.select("name"),
);
witcher?.platforms[0]; // { id: 48, name: "PlayStation 4" }
```

Reference endpoints (platforms, genres, themes, languages…) are read whole and cached for a day,
so they usually cost nothing. The rows can be your own, from a database: only the ids under
`key` are read.

**Returns** the rows, each id under `key` replaced by its row.

A row that several others point to is the same object in each, and an id IGDB deleted is
dropped. A key IGDB fills with values, not ids (`tags`, `hypes`, `first_release_date`), throws.
For a reference endpoint, `cache(ttlMs)` on `target` changes the day, and `cache(false)` reads
by id.

## defineView()

```ts
defineView(endpoint: "games", { select?, with? })
```

Defines games with data from other endpoints attached, each under its key: time to beat, characters, release dates, websites… (any endpoint that points to games, see `findByGames()`).

```ts
const gamePage = igdb.defineView("games", {
  select: ["name", "cover.image_id"],
  with: {
    timeToBeat: igdb.game_time_to_beats.select("normally", "completely"),
    characters: igdb.characters.select("name", "mug_shot.image_id"),
  },
});
await gamePage.findById(1942); // one multiquery
await gamePage.where((g) => g.rating.gte(90)).limit(20); // the games, then all their rows
```

A view reads like a query and sends nothing before `await`: `where`, `search`, `sort`, `limit`
and `offset`, then `first()`, `findById()`, `findByIds()`, `count()`, `withCount()` or
`iterate()`. By id, the games and their rows leave together, in one multiquery for a game with
six keys. A list needs the ids of its games first, so it takes a second round.

| Option | Type | |
|---|---|---|
| `select?` | `FieldPath[]` | The games' own fields, as in `select()`. |
| `with?` |  | What to attach to each game: a query per key, which finds the rows that point to it. |

A key cannot have the name of a field of games: name the rows of `collection_memberships`
`memberships`, not `collections`. A query whose rows point to games by another field than `game`
says which with `linkedBy()`.

## popularitySnapshot()

```ts
popularitySnapshot({ types?, limit?, signal?, priority?, batch? })
```

Today's PopScore rows, one ranked array per type, for a history of your own: IGDB keeps only the latest value of each game and type.

```ts
const playing = { types: PopularityType.IGDBPlaying, limit: 100 };
for await (const rows of igdb.popularitySnapshot(playing)) {
  await db.saveRanking(rows); // 100 rows of one type, the first of rank 1
}
```

`limit` reads only the most popular rows of each type, 500 per request. Without it every row is
read: about 700,000, in some 145 multiqueries and 40 s at the default rate limit, with three
types at most held in memory. It runs at `background` priority, so interactive queries pass
first.

| Option | Type | |
|---|---|---|
| `types?` | `number \| number[]` | PopScore types to read: `PopularityType` ids, one or several. Default: every type. |
| `limit?` | `number` | Rows per type: only the `limit` most popular rows of each type, read in value order. Default: every row. |

`signal`, `priority` and `batch` are those of `execute()`.

**Returns** `AsyncGenerator<PopularitySnapshotRow[]>`:

| Key | Type | |
|---|---|---|
| `game_id` | `number` | The game's id. |
| `popularity_type` | `number` | What is measured: a `PopularityType` id. |
| `value` | `number` | The measure, to compare within one type only. |
| `rank` | `number` | 1 for the most popular game of this type; equal values share a rank. |
| `calculated_at` | `number \| null` | When IGDB computed the value, in Unix seconds: with `game_id` and `popularity_type`, the key of a history. Each type is refreshed on its own schedule, so types in one snapshot can differ by days. |
| `external_popularity_source` | `number \| null` | Where the metric comes from (`ExternalGameSource`): 121 IGDB, 1 Steam, 14 Twitch. |

A type IGDB returns no rows for is left out. Each type has its own schedule: Steam's peak
players and reviews had not been computed again since 25 November when checked on 23 December
2026.

## raw()

```ts
raw(path: string, body: string, { signal?, priority?, batch?, withCount })
```

Sends a raw Apicalypse body to a path (`games`, `games/count`, `multiquery`).

```ts
await igdb.raw("games", "fields name; where id = 1942;");
// [{ id: 1942, name: "The Witcher 3: Wild Hunt" }]
```

With `withCount: true`, returns `{ data, total }`: `total` is IGDB's `x-count` header, the matches of the `where` whatever the `limit` (approximate with `search`), and `null` when IGDB sends none, as for a count or a multiquery.

| Option | Type | |
|---|---|---|
| `withCount` | `true` | Also reads `x-count`, the number of matches. |

`signal`, `priority` and `batch` are those of `execute()`.
