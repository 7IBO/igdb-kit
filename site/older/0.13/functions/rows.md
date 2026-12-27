# Reading rows

What ends a query on any endpoint. `await` alone gives the rows, 10 by default.

In the guides: [Reading results](/guides/queries#reading-results) and [The first copy](/guides/local-copy#the-first-copy).

## first()

The first result, or null.

```ts
await igdb.platforms
  .select("name")
  .where((p) => p.abbreviation.eq("PS5"))
  .first();
// { id: 167, name: "PlayStation 5" }
```

**Returns** the row, or `null`.

## firstOrThrow()

The first result; throws `NotFoundError` when nothing matches.

```ts
const { id } = await igdb.platforms
  .where((p) => p.slug.eq("ps5"))
  .firstOrThrow();
id; // 167
```

**Returns** the row.

## findById()

```ts
findById(id: number)
```

The row with this id, or null.

```ts
await igdb.games.select("name").findById(1942);
// { id: 1942, name: "The Witcher 3: Wild Hunt" }
await igdb.games.select("name").findById(999_999_999); // null
```

The query's `offset` and `sort` do not apply.

**Returns** the row, or `null`.

## findByIdOrThrow()

```ts
findByIdOrThrow(id: number)
```

The row with this id; throws `NotFoundError` when it does not exist (or the `where` excludes it).

```ts
const { name } = await igdb.games.select("name").findByIdOrThrow(1942);
name; // "The Witcher 3: Wild Hunt"
```

**Returns** the row.

## findByIds()

```ts
findByIds(ids: number[])
```

The rows with these ids, in the order given.

```ts
await igdb.games.select("name").findByIds([1942, 1020]);
// [{ id: 1942, name: "The Witcher 3: Wild Hunt" }, { id: 1020, name: "Grand Theft Auto V" }]
```

One row per id: an id given twice comes once, where it first appears, and an id IGDB does not
have is left out. The query's `offset` and `sort` do not apply. For a long list,
`sync({ ids })` reads the rows page by page instead of holding them all.

**Returns** the rows, as selected.

How it reads: 500 ids at a time, fewer when the selected rows are heavy, sent together in
multiqueries. A part IGDB finds too heavy, or of 100 rows or more that gets no answer in time,
is asked again in two halves. Nothing is sent before the query is awaited.

## findBy()

```ts
findBy(field, ids: number[])
```

The rows whose `field` points to each of these ids, such as the editions of games, their DLCs or the subsidiaries of companies, as a map from id to rows.

```ts
const editions = await igdb.games
  .select("name")
  .findBy("version_parent", [1942]);
editions.get(1942)?.[0];
// { id: 22439, name: "The Witcher 3: Wild Hunt - Game of the Year Edition" }
```

Every row comes back, not just 10, and every id is in the map, with an empty array when nothing
points to it. The query's fields and `where` apply to the rows, its `sort` and `limit` to each
id's rows.

**Returns** a `Map` from each id to its rows.

Any relation or `..._id` field works, including the 95 relations that have no field back:
on games, `"version_parent"` gives the editions, `"parent_game"` the DLCs, mods and remakes,
`"bundles"` the games in a bundle; `igdb.companies.findBy("parent", ids)` gives the
subsidiaries. A row that points to several of the ids is under each, and the sort field need
not be selected.

## findByGames()

```ts
findByGames(gameIds: number[])
```

The rows that point to each of these games, such as their `release_dates`, `websites`, `game_time_to_beats` or `characters`, as a map from game id to rows.

```ts
const dates = await igdb.release_dates
  .select("date", "platform.name")
  .findByGames([1942, 1020]);
dates.get(1942)?.[0];
// { id: 974206, date: 1611792000, platform: { id: 130, name: "Nintendo Switch" } }
```

Every row comes back, not just 10, and every game is in the map, with an empty array when
nothing points to it. The query's fields and `where` apply to the rows, its `sort` and `limit`
to each game's rows: `select("human").sort("date").limit(1)` gives each game's first release
date.

**Returns** a `Map` from each id to its rows.

It follows the field `game` (or `game_id`) of the rows, or their array `games`. A row that
points to several of the games is under each of them. Ids are split by 500 and every page of
500 rows is read, sent together in multiqueries. The sort field need not be selected.

`covers.findByGames()` gives the main cover and the alternative, square and historical ones,
which `image_type` tells apart. The covers of a region belong to a localized title, not to the
game: read them with `localizedCover()`.

## count()

Number of rows matching the `where` (and `search`).

```ts
await igdb.games
  .where((g) => g.platforms.any(Platform.PlayStation5))
  .count();
// over 15,000
```

**Returns** `number`.

## withCount()

The page and the total number of matches in one call (from the `x-count` header).

```ts
const page = await igdb.games
  .select("name")
  .where((g) => g.rating.gte(90))
  .limit(20)
  .withCount();
page.total; // over 1,200
page.hasMore; // true
```

The total is approximate with `search`. Not batchable.

**Returns** `CountedPage`:

| Key | Type | |
|---|---|---|
| `data` | `array` | The rows of this page. |
| `total` | `number` | Matches in all, from IGDB's `x-count` header; approximate with `search`. |
| `offset` | `number` | The query's `offset`: the rows before this page. |
| `limit` | `number` | The query's `limit`: the page size asked for. |
| `hasMore` | `boolean` | True when matches come after this page: `offset + limit < total`. Read it rather than count the rows: with `search`, IGDB leaves a page a few rows short before the last one. |

## iterate()

```ts
iterate({ signal?, priority?, batch?, pageSize? })
```

Iterates over every match with an id cursor (`where id > last; sort id asc`), `pageSize` (1 to 500, default 500) at a time, fewer when the selected rows are heavy.

```ts
const ps5 = igdb.games
  .select("name")
  .where((g) => g.platforms.any(Platform.PlayStation5));
for await (const game of ps5.iterate()) {
  console.log(game.id, game.name);
}
```

Stable even if rows are added meanwhile, and fast at any depth unlike `offset`.

Rows come in the order of their id, and any other `sort()` throws: sort them once read. A page
IGDB finds too heavy, or too long to build, is asked again at half its size.

| Option | Type | |
|---|---|---|
| `pageSize?` | `number` | Rows read at a time, 1 to 500. Default 500, fewer when they are heavy. |

`signal`, `priority` and `batch` are those of `execute()`.

**Returns** the rows one by one, for `for await`.

## sync()

```ts
sync(options?)
```

Every match, page by page, to copy an endpoint into your own storage.

```ts
for await (const page of igdb.games.select("*").sync({ since: "2026-12-01" })) {
  await db.saveGames(page); // up to 500 games
}
```

Pass `since` to get only what changed: ten minutes before the previous sync started, since
`updated_at` follows IGDB's clock and a row can change while a sync reads. Pages arrive in id
order, at `background` priority, so interactive queries pass first.

| Option | Type | |
|---|---|---|
| `concurrency?` | `number` | Pages requested or waiting to be read at once. Default 40, which automatic batching sends as a few multiqueries; fewer when pages are heavy, so that about 64 MB of pages are held. |
| `cursorThreshold?` | `number` | Up to this many matches, pages are read one after another with an id cursor. Default 0. |
| `ids?` | `number \| number[]` | Reads only the rows with these ids, one id or several, such as the covers of the games that changed: each row once, in id order. The `where`, `since` and `concurrency` still apply, `cursorThreshold` does not. |
| `since?` | `DateInput` | Only the rows whose `updated_at` is at or after this date. 23 endpoints have no `updated_at`, and refuse it: `covers`, `screenshots`, `artworks`, `websites`, `game_videos`, `alternative_names`, `age_ratings`, `platform_versions`, `search`… Read their rows by `ids`. |

`signal`, `priority` and `batch` are those of `execute()`.

**Returns** the rows a page at a time, for `for await`.

With `ids`, a page asks for its rows by id instead: the first alone, then up to `concurrency`
at once. An empty `ids` gives nothing, without a request. In a loop over endpoint names,
`since` is accepted when every endpoint of the list has an `updated_at`.

A sync that stopped halfway goes on from the last id it saved, with the same `since`:

```ts
const { lastId, since } = await db.checkpoint("games");
const rest = igdb.games.select("*").where((g) => g.id.gt(lastId));
for await (const page of rest.sync({ since })) {
  await db.saveGames(page); // and the id of its last game, in the same transaction
}
```

The next `since` then comes from the time the stopped sync started, not from the restart.

How it reads: the first page goes out with the count, the others in parallel, grouped in
multiqueries. Each starts on the last row of the previous one: when rows are added or removed
meanwhile, the ones in between are read again, so none is missed. A page IGDB refuses for its
size, or that gets no answer in time, is asked again in halves. Any error that lasts ends the
sync. All 79,000 companies with two fields take 17 requests and 5 seconds; the 397,000 games
with every field, about 265 requests, 90 seconds and 770 MB (December 2026).

## removed()

```ts
removed(ids: number[])
```

The ids among these that IGDB no longer has, each with the reason and the replacement when IGDB gives them.

```ts
const gone = await igdb.games.removed(storedIds);
// [{ id: 422306, reason: "Duplicate", replacement: 399156 }, { id: 202354, reason: "Invalid", replacement: null }]
```

For a local copy: `sync({ since })` never shows a deletion, and webhooks miss those made while
you were not listening. The reason and the row that replaces a duplicate come from IGDB's
`reports`, which cover games, companies and game localizations; most deletions have no report.
Ids are checked 500 per query, batched; the query's fields and `where` are not used.

**Returns** `RemovedRow[]`:

| Key | Type | |
|---|---|---|
| `id` | `number` | The id asked about, which IGDB no longer has. |
| `reason` | `string \| null` | Why IGDB removed it, as its report says: `"Duplicate"`, `"Invalid"` or `"Violates policies"`. Null when there is no report: most deletions have none, and only games, companies and game localizations get reports. |
| `replacement` | `number \| null` | The row that replaces a duplicate, following the chain when that one was removed too. Null when there is none, or when the chain ends on a row that no longer exists. |
