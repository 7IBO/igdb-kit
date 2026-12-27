---
"igdb-kit": minor
---

A wrong filter is refused before it is sent, and the error says what to write instead.

TypeScript refuses most of them as you write: this is for JavaScript, and for a value that comes from a form or an address.

- `g.rating.gte("90")` says `rating.gte() takes a number, got the text "90"`, where IGDB said `Syntax Error`.
- `g.platforms.any("167")` says `platforms.any() takes ids of platforms, got the text "167": pass a number`. IGDB answers it with an error 500, so it was sent again for 30 seconds.
- `g.platforms.contains("Play")` says `platforms holds ids: use platforms.name.contains()`.
- A function given to `where()` that forgets its `return` says so, and `sort("rating", "DESC")` says that it takes `"desc"`.

A filter on the `id` of a relation goes on the relation itself. IGDB ignores `genres.id = (5)`, with no error, and gives every game: `g.genres.id.in(5)` now sends `genres = (5)`.

In JavaScript, several values can come in a list: `select(["name", "cover"])`, `and([a, b])`, `named(["RPG", "Shooter"])`. A number is a text where the field holds one: `uid.eq(730)` finds a Steam id, which IGDB refused.

Breaking changes:

- `g.genres.id.eq(5)`, `g.cover.id.isNull()` and the other filters on the `id` of a relation now filter. They gave every row, or an error on `g.involved_companies.company.id`.
- On the `id` of a relation to several rows, such as `genres`, `ne()`, `notIn()`, `gt()`, `gte()`, `lt()`, `lte()` and `between()` are refused, where they left nothing out. To leave a genre out, use `g.genres.none(5)`.
- `g.genres.eq(5)`, and `ne()`, `gt()`, `gte()`, `lt()`, `lte()` and `between()` on a field that holds several values are refused. The types never had them. IGDB reads `genres = 5` as this genre and no other: use `any()`, `none()` or `exactly()`.
- `g.platforms.any(["6", "48"])` is refused, where such a list passed by accident. Write `any(...ids.map(Number))`.
- `search(undefined)` is refused, where it searched for nothing and gave every row. Leave the call out.
- The `QueryError` of a value that IGDB refused has no `status`, since nothing is sent: it had IGDB's 400. A server that answers with `error.status` has to choose 400 itself for a `QueryError`.
