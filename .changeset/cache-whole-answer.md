---
"igdb-kit": patch
---

`cache()` keeps the whole answer of `popular()`, `weightedPopular()`, `releases()` and `findByExternalIds()`.

It kept their games only: the ranking, the release dates and the store products were asked again each time. With heavy fields, the second call can still ask for the games once more: igdb-kit has just learned what they weigh, and reads fewer at a time.
