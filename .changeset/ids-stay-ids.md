---
"igdb-kit": patch
---

`select("platforms")` always gives ids, even when another query sent with it reads the platforms' names.

Two parts of a page ask for the same game: one with `select("platforms.name")`, the other with `select("platforms")`. igdb-kit sends both in one multiquery, and IGDB then answers `[{ id: 6 }]` to the second, where its type says `[6]`: `platforms.includes(6)` was false, with no error.

Every relation had it, `cover` and `game_type` too, and so did a query that reads one in two places, such as `select("platforms", "dlcs.platforms.name")`. They all give what their type says. `raw()` still gives the answer as IGDB writes it.
