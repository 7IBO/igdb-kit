---
"igdb-kit": minor
---

`releasedIn()` without a platform, a region or a date leaves out the games that have no release date.

For IGDB, a game with no release date has an empty status too, which is what `releasedIn()` asks for by default.

Breaking changes:

- `g.releasedIn({})` gave 395,900 games, 62,200 of them with no date: it now gives the others. To keep them too, write `or(g.releasedIn({}), g.release_dates.isNull())`. The same goes for a `releasedIn()` that has `statuses` alone, with `null` among them.
