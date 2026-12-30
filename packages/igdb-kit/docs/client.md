# Limits, errors and cache

IGDB limits what one key can ask. igdb-kit keeps to these limits by itself: send your queries when you need them.

## What IGDB allows

| IGDB allows | igdb-kit |
|---|---|
| 4 requests a second and 8 open at once, for one key | Makes the others wait. After a 429, it pauses, then slows down |
| 10 queries in one request | Groups the queries sent together |
| 500 rows in an answer | Reads the next pages with `iterate()` and `findByIds()` |
| 10 MB in an answer | Keeps its groups and its pages smaller |
| 27 seconds of work on a query | Throws a `QueryTimeoutError`. A page of `iterate()` that is too long to build is read again in two halves |
| 25 tokens alive for one key | Keeps one, and renews it before it ends |

The limits belong to the key: two servers share them ([Several servers](production.md#several-servers)), and so do two requests of a Cloudflare Worker ([Serverless](production.md#serverless)).

## Send queries together

Queries sent at the same time leave in one request, up to 10 of them:

```ts
const [game, genres] = await Promise.all([
  igdb.games.select("name").findById(1942),
  igdb.genres.select("name").limit(50),
]);
```

`batch()` does the same, and gives each answer a name:

```ts
const { top, total } = await igdb.batch({
  top: igdb.games.select("name").sort("total_rating_count", "desc").limit(5),
  total: igdb.games.where((g) => g.total_rating.gte(90)).count(),
});
// top: { id: number; name?: string }[], total: number
```

Several `findById()` with the same fields, one per card of a page for example, become a single query: sixty cards, one request.

`search()` and `withCount()` are never grouped.

## Keep an answer

```ts
const genres = await igdb.genres.select("name").limit(50).cache(); // for a day
```

For a day, the same query gets this answer without a request. Another duration goes in milliseconds: `cache(3600_000)` keeps it an hour. Answers stay in memory, 1,000 of them at most.

To keep every answer, give `cacheTtlMs` to `createIGDB()`. `cache(false)` then leaves one query out. In Next.js, use `"use cache"` instead: [A game, asked once a day](nextjs.md#a-game-asked-once-a-day).

## Errors

Every error of a request is an `IGDBError`, whether IGDB, Twitch or igdb-kit refuses it:

```ts
import { IGDBError } from "igdb-kit";

try {
  await igdb.games.select("name").search("zelda").limit(10);
} catch (error) {
  if (!(error instanceof IGDBError)) throw error;
  console.error(error.name, error.status, error.query); // the HTTP status, and the query that was sent
}
```

A wrong query ends there too, before any request: its `QueryError` has no `status` and no `query`. Writing one never throws, so a `try` around the `await`, or one `.catch()`, gets every error.

Too many requests, a failure of IGDB's servers or of the network: igdb-kit sends the request again for 30 seconds, then throws. The other errors reach you at once, except for a filter written as a text that IGDB fails on each time: igdb-kit gives IGDB 10 to 20 seconds to come back, and up to 40 when you raise `retryTimeoutMs`. Every query that comes through [`igdbProxy()`](production.md#from-the-browser) is such a text.

| Error | When |
|---|---|
| `QueryError` | The query is wrong: a `limit` above 500, a field that does not exist, a filter written as a text that IGDB fails on each time. Or IGDB's firewall refuses it |
| `NotFoundError` | `findByIdOrThrow()` found nothing, or no row has the name given to `named()`: `suggestions` lists the closest |
| `AuthError` | Your key is missing, or Twitch or IGDB refuses it |
| `TierError` | Your key does not open this endpoint |
| `QueryTimeoutError` | IGDB gave up on the query after 27 seconds |
| `PayloadTooLargeError` | The answer would pass 10 MB: `suggestedLimit` gives a `limit` that fits |
| `RateLimitError` | IGDB still answers 429 after 30 seconds |
| `NetworkError` | IGDB or Twitch still fails after 30 seconds, or a page could not download the rest of [`igdb-kit/browser`](production.md#from-the-browser) |

IGDB's firewall takes a text such as `<svg>`, `onclick=` or `../` for an attack. When a visitor types one, its query throws a `QueryError` that says so, and the queries sent with it are answered. Show no result, with a `.catch()` on the query that holds the text:

```ts
import { QueryError } from "igdb-kit";

const gamesNamed = (typed: string) =>
  igdb.games
    .select("name")
    .where((g) => g.name.contains(typed))
    .catch((error) => {
      if (error instanceof QueryError && error.message.includes("firewall")) return [];
      throw error;
    });
```

[`searchAll()`](finding-games.md#a-search-box) sends the words of a text without these signs, except with `order: "igdb"`, which sends it as typed.

To give up sooner, pass a signal. The query then rejects with the signal's own error, here a `TimeoutError`:

```ts
const games = await igdb.games
  .select("name")
  .search("zelda")
  .execute({ signal: AbortSignal.timeout(5000) }); // 5 seconds in all
```

## Next

- [In production](production.md): several servers, a serverless app, the browser, and what to watch
- [Queries, reading results](queries.md#reading-results): thousands of rows, a page at a time
- [Local copy](local-copy.md): IGDB in your own database, when 4 requests a second are not enough
