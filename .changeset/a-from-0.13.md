---
"igdb-kit": minor
---

What to change in code written for 0.13, the changes that give no error first.

Breaking changes:

Another answer, with no error:

- `companies(game)` after `companyFields()`: `developers` is `[{ id: 908, name: "CD Projekt RED" }]`, where it was `[908]`. `franchisesOf(game)` after `franchiseFields()`: `main` is `{ id: 452, name: "The Witcher" }`, where it was `452`. `/company/${developer}` becomes `/company/${developer.id}`, and TypeScript does not underline it. With fields in the parentheses, `companyFields("name")`, nothing changes.
- `searchAll()`: other games, the best known ones first. `ne()` and `notIn()` in `where.game` keep the games whose field is empty, `alternativeTitles: false` finds a game by its own name alone, and only a hit found by another of its names has an `alternative_name`.
- `match()`: once a game scores 0.9, only the games with that very title come.
- A filter on the `id` of a relation, such as `g.genres.id.eq(5)` or `g.cover.id.isNull()`: it filters, where it gave every game.
- `releasedIn()` without a platform, a region or a date, such as `g.releasedIn({})`: it leaves out the games with no release date.
- `playableTogether()` with `platforms`: a row of `multiplayer_modes` that names no platform counts for those of its game, where it counted for all.
- `multiplayer(game, platform)`: the same. It reads `platforms`, so add it to the `select()`. TypeScript asks for it. In JavaScript nothing does, and a row that names no platform gives `null`.
- `cache()` on a ranking, `releases()`, `findByExternalIds()` or `match()`: it keeps all that they read. Pass the longest time you accept to show an old ranking or an old date.

Another error:

- A wrong query fails when it is awaited: put the `await` inside the `try`.
- A value that IGDB refused, such as `slug.eq(undefined)`, no longer reaches it. The `QueryError` has no `status`, where it had IGDB's 400: a server that answers with `error.status`, as Express does on its own, answers 500 until you choose 400 yourself.
- When IGDB is down, always a `NetworkError`, where it was sometimes a `QueryError`. `igdbProxy()` then answers 503, where it answered 500 or 502, and so it does when IGDB refuses your key.
- `developedBy("")` and `publishedBy("")`: a `QueryError`, where it was a `NotFoundError`.

An error, where there was an answer:

- A name with a `%`, such as `developedBy("Ubisoft%")`, or a name that 500 rows have, such as `g.videos.named("Trailer")`. The entry on `named()` below has the code to write instead.
- `g.genres.eq(5)`, `ne()`, `gt()` and the like on a field of several values, and `ne()`, `notIn()`, `gt()` and the like on its `id`. Write `any()`, `none()` or `exactly()`.
- Numbers written as texts in a list, `any(["6", "48"])`, and `search(undefined)`.
- `releases()` with a company that IGDB does not know, when no game comes out in that period: the list was empty.
- `searchAll()` with `order: "igdb"` and a `where.game` that goes two relations away.
- `searchAll()` behind `igdbProxy({ endpoints })`: it reads other endpoints than before.
- `createIGDB({ clientId: "", clientSecret })`. In a test, give it any text.

Only the types change for enums: one of another table no longer compiles, nor does your own where igdb-kit has one.

Each change has its details below.
