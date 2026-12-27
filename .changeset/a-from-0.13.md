---
"igdb-kit": minor
---

Coming from 0.13, look for these in your code: the first ones give another answer, with no error.

Breaking changes:

The answer changes, with no error:

- `companies(game)` and `franchisesOf(game)`, after `companyFields()` or `franchiseFields()`: `[{ id, name }]`, where they gave `[id]`. `/company/${developer}` becomes `/company/${developer.id}`, which TypeScript does not underline.
- `g.genres.id.eq(5)`, and every filter on the `id` of a relation: it filters, where it gave every game.
- `g.releasedIn({})`: the games with no release date are left out.
- `match()`: once a game scores 0.9, only the games with that very title come.
- `searchAll()`: `ne()` and `notIn()` in `where.game` keep the games whose field is empty, `alternativeTitles: false` finds a game by its own name alone, and fewer hits have an `alternative_name`.
- `cache()` on a ranking, on `releases()` or on `findByExternalIds()`: it keeps the ranking, the dates and the store ids too. Give it the age you accept.
- When IGDB is down: always a `NetworkError`, and the status 503 through `igdbProxy()`, where it could be a `QueryError` and 502.

An error says what to write instead:

- A name with `%`, such as `developedBy("Ubisoft%")`, or one that 500 rows have.
- `eq()`, `ne()`, `gt()` and the like on a field of several values, such as `g.genres.eq(5)` and `g.genres.id.ne(5)`, numbers written as texts, `any(["6", "48"])`, and `search(undefined)`.
- `createIGDB({ clientId: "", clientSecret })`.
- `searchAll()` behind `igdbProxy({ endpoints })`, which reads other endpoints than before.

A wrong query rejects when it is awaited: a `try` around its writing alone no longer gets the error.

In types only, an enum of another table is refused, and one of your own where igdb-kit has its own. Each change has its details below.
