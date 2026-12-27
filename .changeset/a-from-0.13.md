---
"igdb-kit": minor
---

What to change in code written for 0.13, the changes that give no error first.

Breaking changes:

Another answer, with no error:

- `companies(game)` after `companyFields()`, and `franchisesOf(game)` after `franchiseFields()`: `developers` is `[{ id: 908, name: "CD Projekt RED" }]`, where it was `[908]`. `/company/${developer}` becomes `/company/${developer.id}`, and TypeScript does not underline it. With fields in the parentheses, `companyFields("name")`, nothing changes.
- `searchAll()`: other games, the best known ones first. `ne()` and `notIn()` in `where.game` keep the games whose field is empty, `alternativeTitles: false` finds a game by its own name alone, and only a hit found by another of its names has an `alternative_name`.
- `match()`: once a game scores 0.9, only the games with that very title come.
- A filter on the `id` of a relation, such as `g.genres.id.eq(5)` or `g.cover.id.isNull()`: it filters, where it gave every game.
- `releasedIn()` without a platform, a region or a date, such as `g.releasedIn({})`: it leaves out the games with no release date.
- `cache()` on a ranking, `releases()`, `findByExternalIds()` or `match()`: it keeps all that they read. Pass the longest time you accept to show an old ranking or an old date.

Another error:

- A wrong query fails when it is awaited: put the `await` inside the `try`.
- A value that IGDB refused, such as `slug.eq(undefined)`, no longer reaches it. The `QueryError` has no `status`, where it had IGDB's 400: a server that answers with `error.status` has to choose 400 itself.
- When IGDB is down, always a `NetworkError`, and a 503 through `igdbProxy()`. It could be a `QueryError`, and a 500 or a 502.
- `developedBy("")` and `publishedBy("")`: a `QueryError`, where it was a `NotFoundError`.

An error, where there was an answer:

- A name with a `%`, such as `developedBy("Ubisoft%")`, or a name that 500 rows have, such as `g.videos.named("Trailer")`. The entry on `named()` below has the code to write instead.
- On a field of several values, such as `genres`: `eq()`, `ne()`, `gt()` and the like, and on its `id`, `ne()`, `notIn()`, `gt()` and the like.
- Numbers written as texts in a list, `any(["6", "48"])`, and `search(undefined)`.
- `releases()` with a company that IGDB does not know, in a window with no date.
- `searchAll()` with `order: "igdb"` and a `where.game` that goes two relations away.
- `searchAll()` behind `igdbProxy({ endpoints })`: it reads other endpoints than before.
- `createIGDB({ clientId: "", clientSecret })`.

Only the types change for enums: one of another table no longer compiles, nor does your own where igdb-kit has one.

Each change has its details below.
