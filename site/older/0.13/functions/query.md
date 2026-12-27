# Building a query

Every endpoint of the client is a query. Each method gives a new query and changes nothing in the first; nothing is sent before `await`. Imported from `igdb-kit`.

In the guides: [Selecting fields](/guides/queries#selecting-fields), [Filtering](/guides/queries#filtering) and [Apicalypse](/guides/apicalypse).

## select()

```ts
select(...fields)
```

Fields to return, as paths: `"name"`, `"cover.image_id"`, `"platforms.*"`, `"*"`.

```ts
await igdb.games
  .select("name", "cover.image_id", "platforms.abbreviation")
  .findById(1942);
// { id: 1942, name: "…", cover: { id: 480513, image_id: "coaarl" }, platforms: […] }
```

Selecting a sub-field of a relation expands it; otherwise a relation comes back as an id. Replaces any previous selection.

## exclude()

```ts
exclude(...fields)
```

Leaves selected fields out of the response, at any depth: `select("*", "cover.*").exclude("summary", "cover.url")`.

```ts
const query = igdb.games
  .select("*", "cover.*")
  .exclude("tags", "cover.checksum");
await query.findById(1942); // every field but these two
```

Only fields the selection covers are accepted (IGDB rejects the others once a relation is expanded); `id` is always returned, and an expanded relation is dropped from `select` instead. Call it after `select`, which resets it.

## where()

```ts
where((fields) => condition)
```

Filters with a typed builder (`g => g.rating.gte(80)`) or a raw Apicalypse condition.

```ts
await igdb.games
  .select("name")
  .where((g) => and(g.mainGames(), g.rating.gte(95), g.rating_count.gte(1000)));
// [{ id: 119171, name: "Baldur's Gate III" }]
```

On `games`, the builder also has filters of its own: `g.developedBy(908)`, `g.publishedBy(50)`, `g.releasedIn({...})`. Called again, it adds its condition to the first.

Conditions on one relation hold for a single row: `and(g.developedBy(908), g.publishedBy(50))`
asks for one company that is both, and matches nothing. A condition two relations away
(`involved_companies.company.name`) can take IGDB 27 seconds, after which it gives up: look the
id up first, as `named()` and `developedBy()` do.

IGDB refuses three filters in every form, so they throw a `QueryError` before the request: a
decimal, on the ratings too (`g.rating.gte(89.5)`: filter on 89, then compare the rows);
`popularity_primitives.value`, but for `isNull()` and `notNull()`; a part of a `checksum`.

A raw condition is sent as it is, unchecked: a field that IGDB replaced, such as `category`,
then matches nothing, without an error. It also works on a query typed over several endpoints,
such as `igdb[name]` in a loop.

## search()

```ts
search(term: string)
```

Full-text search, on searchable endpoints only and never with `sort()`: IGDB returns the rows by relevance, except those of the `search` endpoint, highest id first.

```ts
await igdb.games.select("name").search("elden ring").limit(2);
// [{ id: 325591, name: "Elden Ring Nightreign" }, { id: 119133, name: "Elden Ring" }]
```

IGDB filters a search differently, without an error:
- `ne()` or `notIn()` on a field that holds one value also leaves out the rows where it is
  empty: write `or(g.rating.isNull(), g.rating.ne(80))` instead to keep them;
- a condition two relations away (`involved_companies.company.name`) loses rows, often all of
  them: filter on the relation itself, `g.involved_companies.company.named("Nintendo")`.

## sort()

```ts
sort(field, direction?: "asc" | "desc")
```

Sorts on one scalar field of this endpoint.

```ts
await igdb.games.select("name").sort("rating_count", "desc").limit(3);
// [{ id: 1020, name: "Grand Theft Auto V" }, { id: 1942, … }, { id: 72, name: "Portal 2" }]
```

IGDB supports a single sort field and silently ignores unknown ones and fields of relations (`cover.width`), so those are rejected here.

To rank by a rating, keep the games with enough votes, or games with a single one come first:

```ts
await igdb.games
  .select("name", "total_rating")
  .where((g) => and(g.mainGames(), g.total_rating_count.gte(500)))
  .sort("total_rating", "desc")
  .limit(3);
// [{ id: 1103, name: "Super Metroid", total_rating: 96.1… }, …]
```

## limit()

```ts
limit(count: number)
```

Number of results, 0 to 500.

```ts
const genres = await igdb.genres.select("name").limit(500); // every genre
```

IGDB defaults to 10.

## offset()

```ts
offset(count: number)
```

Skips this many results, to read a page: `limit(20).offset(40)` is the third.

```ts
const page = 3;
await igdb.games
  .select("name")
  .sort("rating_count", "desc")
  .limit(20)
  .offset((page - 1) * 20);
```

To read every match, use `iterate()`, which holds while rows are added.

## cache()

```ts
cache(ttlMs: number | false)
```

Caches the response for `ttlMs` in the client's `cache` store (memory by default), or disables caching for this query with `false`.

```ts
await igdb.genres
  .select("name")
  .limit(500)
  .cache(24 * 3600_000); // kept a day
```

Identical queries then skip IGDB and the rate limit.

## linkedBy()

```ts
linkedBy(field)
```

The field of this query's rows that points to games, for a view (`with`) and `findByGames()`, when it is not the endpoint's own `game` field: `igdb.games.select("name", "version_title") .linkedBy("version_parent")` lists a game's editions, `linkedBy("parent_game")` its DLCs, mods and other children, `linkedBy("bundles")` the content of a bundle.

```ts
const page = igdb.defineView("games", {
  select: ["name"],
  with: {
    editions: igdb.games
      .select("name", "version_title")
      .linkedBy("version_parent"),
  },
});
const witcher = await page.findById(1942);
witcher?.editions[0];
// { id: 22439, version_title: "Game of the Year Edition", … }
```

## execute()

```ts
execute({ signal?, priority?, batch? })
```

Sends the query, with options for this call alone: a `signal` to cancel it, its `priority`, or `batch: false` to send it by itself.

```ts
await igdb.games
  .select("name")
  .limit(5)
  .execute({ signal: AbortSignal.timeout(5_000) });
```

`await` does the same without options.

| Option | Type | |
|---|---|---|
| `signal?` | `AbortSignal` | Aborting stops waiting, takes the request out of the rate limiter's queue, cancels it and stops its retries, unless an identical query still waits on it; a multiquery goes on while one of its other queries is wanted. |
| `priority?` | `"background" \| "interactive"` | `background` requests wait behind `interactive` ones. Default `interactive`, except `sync()`, which reads in the background. |
| `batch?` | `boolean` | Group this query with others sent at the same time into one multiquery. Default: the client's `autoBatch` setting (on). `false` always sends it alone, and so does every query when the client's `multiquery` is false or a proxy refused a multiquery. |

## toApicalypse()

The Apicalypse body this query sends.

```ts
igdb.games
  .select("name")
  .where((g) => g.rating.gte(90))
  .limit(5)
  .toApicalypse(); // "fields name; where rating >= 90; limit 5;"
```

Company names (`developedBy("Nintendo")`) show as name filters, which IGDB accepts; the client looks them up and sends their ids instead.

**Returns** `string`.

## defineSelection()

```ts
defineSelection(endpoint: EndpointName, ...fields)
```

Names a reusable set of fields, checked like `select()`, so a "card" shape can be shared between queries, views and your own types:

```ts
const gameCard = defineSelection(
  "games",
  "name",
  "cover.image_id",
  "platforms.abbreviation",
);
type GameCard = ResultOf<typeof gameCard>;
const games = await igdb.games.select(...gameCard, "summary").limit(10);
```

## MAX_LIMIT

IGDB rejects `limit` above 500 (with a 403).
