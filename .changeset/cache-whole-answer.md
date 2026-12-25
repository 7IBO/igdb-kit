---
"igdb-kit": patch
---

`cache()` keeps the whole answer of `popular()`, `weightedPopular()`, `releases()` and `findByExternalIds()`.

It kept their games only: the ranking, the release dates and the store products were asked again each time.
