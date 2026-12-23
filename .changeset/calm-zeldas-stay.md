---
"igdb-kit": patch
---

`mainGames()` keeps the games without a status after `search()`: IGDB dropped them there, so `search("zelda")` with `mainGames()` gave 18 games instead of 123. The guide and the JSDoc of `search()` say how IGDB filters a search differently.
