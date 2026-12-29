---
"igdb-kit": minor
---

`cache()` keeps an answer for a day, and `match()` takes a title alone.

`igdb.genres.select("name").cache()` threw without a duration, and `match("Dark Souls III")` without an object. The longer forms stay: `cache(3_600_000)` keeps an answer for an hour, and `match({ name, platforms, year })` tells apart the games that share a title.
