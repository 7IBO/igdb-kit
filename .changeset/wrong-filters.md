---
"igdb-kit": minor
---

A filter that IGDB refuses, or reads as another one, throws before it is sent and says what to write instead.

TypeScript refuses most of them as you write: this is for JavaScript, and for a value that comes from a form or an address.

- `g.rating.gte("90")` says `rating.gte() takes a number, got the text "90"`, where IGDB said `Syntax Error`.
- `g.platforms.any("167")` says `platforms takes ids, got the text "167": pass a number`. IGDB answers it with an error 500, so it was sent again for 30 seconds.
- A function given to `where()` that forgets its `return` says so, and `sort("rating", "DESC")` says that it takes `"desc"`.

A filter on the `id` of a relation goes on the relation itself. IGDB ignores `genres.id = (5)`, with no error, and gives every game: `g.genres.id.in(5)` now sends `genres = (5)`.

Several values can come in a list: `select(["name", "cover"])`, `and([a, b])`, `named(["RPG", "Shooter"])`.

Breaking changes:

- `eq()`, `ne()`, `gt()`, `gte()`, `lt()`, `lte()` and `between()` throw on a field that holds several values, such as `genres`. The types never had them. IGDB reads `genres = 5` as this genre and no other: use `any()`, `none()` or `exactly()`.
- `g.genres.id.ne(5)` and `g.genres.id.notIn(5)` throw, where they left no game out. Use `g.genres.none(5)`.
- `g.genres.id.eq(5)`, `g.cover.id.isNull()` and the other filters on the `id` of a relation now filter, where they gave every row.
- `search(undefined)` throws, where it searched for nothing and gave every row. Leave the call out.
