# Moving to igdb-kit

igdb-kit sends any [Apicalypse](/guides/apicalypse) text as it is. Your code can then move one query at a time, and work after each one.

It needs Node.js 20, Bun or Cloudflare Workers, brings no other package, and you can leave it the same way: `toApicalypse()` gives back the text of a query. Only replace a name given to `named()`, `developedBy()` or `publishedBy()` by its id: IGDB is slow to filter on a name.

## 1. Make the client

One for the whole app. It takes the id and the secret of your Twitch application, not a token: igdb-kit asks for the token itself.

```ts
import { createIGDB } from "igdb-kit";

export const igdb = createIGDB({
  clientId: process.env.TWITCH_CLIENT_ID!,
  clientSecret: process.env.TWITCH_CLIENT_SECRET!,
});
```

If your app runs on several servers, add Redis now: [Several servers](/guides/production#several-servers). On [Cloudflare Workers](/guides/frameworks#cloudflare-workers), create the client inside each request instead.

## 2. Send the same text

`raw()` gives the same JSON as before, with the type your code had:

```ts
const body = "fields name, rating; where rating >= 90; sort rating desc; limit 10;";

const games = await igdb.raw<Game[]>("games", body); // unknown, without this type
const { data, total } = await igdb.raw<Game[]>("games", body, { withCount: true }); // x-count
```

This query no longer needs your own token, queue and retry code.

## 3. Write the query

The answer is now typed, and each field checked. A condition can stay a text for a while:

```ts
const games = await igdb.games
  .select("name", "rating")
  .where("rating >= 90") // sent as it is, not checked
  .sort("rating", "desc")
  .limit(10);
```

Then the condition too:

```ts
import { and, Platform } from "igdb-kit";

const games = await igdb.games
  .select("name", "rating")
  .where((g) => and(g.rating.gte(90), g.platforms.any(Platform.PlayStation5)))
  .sort("rating", "desc")
  .limit(10);
```

[Apicalypse](/guides/apicalypse) sets the parts of a query and its filters beside igdb-kit's. `/games/count` becomes `.count()`, the `x-count` header `.withCount()`, and `/multiquery` [queries started together](/guides/client#send-queries-together). For a search box, [`searchAll()`](/guides/finding-games#a-search-box) finds more than `search`.

## From fetch

Before:

```ts
const token = await getToken();
const res = await fetch("https://api.igdb.com/v4/games", {
  method: "POST",
  headers: { "Client-ID": CLIENT_ID, Authorization: `Bearer ${token}` },
  body: `fields name; where id = ${id};`,
});
if (res.status === 429) throw new Error("Too many requests");
const [game] = (await res.json()) as Game[];
```

After:

```ts
const game = await igdb.games.select("name").findById(id); // or null
```

A value is passed as it is: igdb-kit writes the quotes around a name. In place of `res.ok`, catch [an error with a name](/guides/client#errors), such as `QueryError`.

## From igdb-api-node or apicalypse

`apicalypse` is the package under `igdb-api-node`: a query has the same methods in both.

| Before | After |
|---|---|
| `igdb(clientId, accessToken)`, `apicalypse({ headers })` | `createIGDB({ clientId, clientSecret })` |
| `.request("/games")` | `igdb.games`, at the start of the query |
| `response.data` | the answer itself |
| `.fields(["name", "rating"])` | `.select("name", "rating")` |
| `.where("rating > 80")` | the same, then `.where((g) => g.rating.gt(80))` |
| `.where(["rating > 80", "hypes > 10"])` | `.where("rating > 80 & hypes > 10")`, then `and()` |
| `.sort("rating desc")` | `.sort("rating", "desc")` |
| `.search()`, `.limit()`, `.offset()` | the same |
| `.requestAll("/games")` | `.iterate()`, in a `for await` |
| `.query("games", "best")` and `.multi([…])` | [queries started together](/guides/client#send-queries-together), or `igdb.batch({ best: … })` |
| `getTagNumber(1, 5)`, for `tags` | `g.genres.any(Genre.Shooter)` |
| `apicalypse("fields name;")` | `igdb.raw("games", "fields name;")` |

## What changes in the answers

A list holds IGDB's own rows, without a change. A field with no value is missing from the row, as before.

| Call | IGDB | igdb-kit |
|---|---|---|
| `first()`, `findById()` | a list of one, or `[]` | the row, or `null` |
| `count()` | `{ "count": 1272 }` | `1272` |
| `withCount()` | the rows, and a header | `{ data, total, offset, limit, hasMore }` |
| `findByIds([1942, 1020])` | the rows in its own order | the rows in the order of your ids |
| `named("PS5")` | two requests | one call: `NotFoundError` when nothing has this name |

## What you can delete

The token and its renewal, the queue, the retries, the types of the answers, your lists of ids (`const PS5 = 167`), the code that cuts a list of ids in pages, the reading of `x-count`. To find them, search your code for `api.igdb.com`, `oauth2/token`, `Client-ID` and `x-count`.

## For an AI assistant

The steps to give to an assistant, or to follow as one. The package holds the guides, listed in `node_modules/igdb-kit/llms.txt`.

1. Search the code for `api.igdb.com`, `igdb-api-node`, `apicalypse`, `oauth2/token` and `Client-ID`. List each call with its file before you change anything.
2. Add one module for the client, with the id and the secret read from the environment. On Cloudflare Workers, make it a function to call inside each request. Delete the token's code only when nothing calls it.
3. Move each call in two steps, and run the tests after each: `igdb.raw(path, body)` with the same body first, then the typed query.
4. Write the typed query from the tables of [Apicalypse](/guides/apicalypse). Take an enum for a fixed value (`Platform`, `GameType`, `Genre`…). Keep `named()` for a name that the code learns when it runs, and for an endpoint without an enum.
5. Give each caller what it had: `first()` and `findById()` give the row and not a list of one, `count()` a number.
6. When a field does not compile, IGDB probably replaced it (`category`, `region`): the list of [Replaced fields](/guides/raw-api#replaced-fields) gives the new one. Do not hide it in a `where()` with a text.
7. When igdb-kit has a function for the feature, use it: `searchAll()`, `findByExternalIds()`, `match()`, `family()`, `popular()`, `releases()` ([what else igdb-kit does](/guides/compared#what-else-igdb-kit-does)).
8. Check the types, run the tests, then send each query once with the app's own key.

## Next

- [Queries](/guides/queries): the filters, the dates and the traps
- [Limits, errors and cache](/guides/client): what the client does with each request
- [In production](/guides/production): before you go live
