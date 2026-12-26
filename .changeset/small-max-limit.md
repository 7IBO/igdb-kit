---
"igdb-kit": patch
---

Behind `igdbProxy({ maxLimit: 50 })`, the functions that read 500 rows at a time read them in pages, and no longer fail.

`findByIds()`, `iterate()`, `named()`, `expand()`, `releases()`, `searchAll()` and most of the others ask for more rows than they show you. The proxy refused them: `limit 500 is above this proxy's maximum of 50`. The client now learns the maximum from the first refusal, and gives the same answer in more requests.

`igdb.games.limit(100)` is still refused: ask for 50, then for the next ones with `offset(50)`.
