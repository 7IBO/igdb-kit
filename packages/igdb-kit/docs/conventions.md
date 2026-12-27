# Conventions

The same rules hold across the library, so that one part of it tells you how the others behave.

## Names

IGDB's data keeps IGDB's names, in snake_case. What igdb-kit adds is in camelCase.

| Written in | What | Examples |
|---|---|---|
| snake_case | Endpoints, fields and the rows they return | `release_dates`, `first_release_date` |
| camelCase | Methods, options and computed objects | `findByGames()`, `includeWorldwide`, `minimumAge` |

A row meant to be stored keeps IGDB's columns, such as `calculated_at` in `popularitySnapshot()`.

## Methods

An endpoint only has the methods that work on it.

| Type | Endpoints | Its own methods |
|---|---|---|
| `GamesQuery` | `games` | `popular()`, `weightedPopular()`, `releases()`, `findByExternalIds()`, `match()`, `family()`, `series()`, `catalog()` |
| `GameLinkedQuery` | The 25 endpoints whose rows point to games, such as `release_dates` or `characters` | `findByGames()` |
| `Query` | Every other endpoint | None |

Every query has `findBy()`. `QueryOf<"release_dates">` names the type of an endpoint, and `select()`, `where()` and the other builder methods keep it. `IGDBClient` is the type of the client, for a function that receives it.

## Placement

- A method that returns an endpoint's rows is on that endpoint, even when it reads others along the way: `igdb.games.popular()`, `igdb.release_dates.findByGames()`.
- The rest is on the client: `igdb.batch()`, `igdb.searchAll()`, `igdb.expand()`, `igdb.popularitySnapshot()`.
- Functions that send no request are in `igdb-kit/game`. Those over the rows of a client method sit beside it in `igdb-kit`, such as `rankChanges()` over `popularitySnapshot()`.
- The schema as data is in `igdb-kit/schema`. Server pieces are in `igdb-kit/proxy`, `igdb-kit/redis` and `igdb-kit/webhooks`. `igdb-kit/browser` holds the `createIGDB()` of a page: the rest stays in `igdb-kit`.

## Laziness

Nothing is sent before it is awaited or executed: queries, views, and the `Task` that methods taking several requests return.

- All three are typed as promises, and go where one is expected, such as the `queryFn` of TanStack Query or `Promise.all()`. What wants a real one takes `query.execute()`: `instanceof Promise`, Bun's `expect(…).resolves`, or React's `use()`, which keeps its answer.
- A query or a view is sent again each time it is awaited. A task sends its requests once, however many times it is awaited.
- A wrong query rejects once it is awaited, and nothing is sent: `select()`, `where()` and the others never throw. `toApicalypse()`, `defineView()` and `defineSelection()`, which give no promise, throw at once.
- `execute()` always sends, and takes the request options (`signal`, `priority`, `batch`).
- Every query, view and task goes in `batch()`.
- `iterate()`, `sync()` and `popularitySnapshot()` are read with `for await`, and take the request options among their own.
- `batch()`, `raw()` and the `webhooks` methods send at once.

The methods that return a task: `findByIds()`, `findByGames()`, `findBy()`, `findByExternalIds()`, `match()`, `removed()`, `popular()`, `weightedPopular()`, `releases()`, `family()`, `series()`, `catalog()`, `searchAll()` and `expand()`.

## Options

| Option | Means |
|---|---|
| `limit` | The number of results: 10 by default, 500 at most. `match()` gives 5 by default, `releases()` the whole window. `popularitySnapshot()` takes it per measure. |
| `offset` | The results to skip. |
| `pageSize` | The rows of one page read by `iterate()`. |
| `concurrency` | The pages `sync()` requests at once. |
| `maxRows` | A cap on the rows read. A method that ranks (`popular()`, `weightedPopular()`) returns the best it found within it; `releases()`, which lists everything, throws rather than return part of the list. |
| `incomplete: "throw"` | Makes `popular()` and `weightedPopular()` throw instead of ranking within `maxRows`. |

- Options that filter on ids have plural names and take one id or several: `platforms`, `regions`, `statuses`, `gameTypes`, `types`.
- `releaseDate()` takes one `platform` and one `region`, since they choose the date to show rather than filter.
- A boolean that widens a filter starts with `include`: `includeWorldwide`, `includeEditions`.

## Dates

- A date argument (`DateInput`) takes a `Date`, a `"YYYY-MM-DD"` or ISO string, or Unix seconds.
- A number in milliseconds, such as `Date.now()`, is refused with a `QueryError`.
- Rows keep IGDB's Unix seconds. Computed objects give `Date`s, such as the `start` and `end` of a release.

## Missing values

- A row leaves out the fields IGDB leaves out.
- A computed object has all its keys, with `null` where there is no value, so that it survives `JSON.stringify` and Next.js props.
- A lookup that finds nothing returns `null`: `first()`, `findById()`, `releaseDate()`.
- `imageUrl()` is the exception: it returns `undefined` without an image, which `<img src>` accepts.

## Ids and enums

IGDB's ids everywhere, in options and in computed objects, written with igdb-kit's enums: `Platform.NintendoSwitch`, `ReleaseDateStatus.FullRelease`. For an id that has an enum, the types refuse one of another table, such as `Genre.Shooter` for a platform, and take any number, since IGDB adds rows. Strings are kept for igdb-kit's own notions: `precision`, `match`, `store`, `relation`, `kind`.

## Rows of your own

Each call gets rows of its own, even when it shares a request with another or reads the cache: you can write on them. Within one answer, a row that several others point to is one object: a company after `expand()`, or a character of two games after `findByGames()`, `findBy()` or in a view.

## Errors

| Error | When |
|---|---|
| `QueryError` | Anything wrong with a query, whether igdb-kit finds it before sending or IGDB rejects it. |
| `NotFoundError` | A `*OrThrow()` method that finds nothing, and a name that matches nothing (`named()`, `developedBy()`, `publishedBy()`). |
| `TypeError` | A wrong argument outside any query, such as something that is not an image id. |

The error of a request carries its `endpoint` and its `query`, and the HTTP `status` when the answer was an error. A wrong query is not sent: its `QueryError` has no `query` and no `status`, and its `message` names what is wrong.

## Renames

A renamed method or option, or a replaced way to pass options, keeps working for one minor version, marked deprecated so that editors strike it through.

## Next

- [Functions](../functions.md): every one in a line, by what it is for
- [Queries](queries.md): these rules at work, from `select()` to `limit()`
