---
"igdb-kit": minor
---

A query is typed as a promise, for what expects one, such as the `queryFn` of TanStack Query.

With `queryFn: () => igdb.games.select("name").first()`, `data` is typed as the game. It was typed as the query, and needed an `async` function around it. A view is a promise too.

Nothing changes when the code runs: a query sends nothing before it is awaited, and is sent again each time.
