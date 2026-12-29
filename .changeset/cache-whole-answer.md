---
"igdb-kit": minor
---

`cache()` keeps the whole answer of `popular()`, `weightedPopular()`, `releases()` and `findByExternalIds()`.

It kept their games only: the ranking, the release dates and the store products were asked again each time. They now age with the games: `cache(7 * 86_400_000).popular(PopularityType.IGDBPlaying)` keeps the same ranking for a week. With heavy fields, the second call can still ask for the games once more: igdb-kit has just learned what they weigh, and reads fewer at a time.

Breaking changes:

- A ranking or a release date can be as old as the time given to `cache()`, where it was read again at each call. Pass the longest you accept.
