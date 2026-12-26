---
"igdb-kit": patch
---

`releasedIn()` without a platform, a region or a date leaves out the games that have no release date.

`g.releasedIn({})` gave 395,629 games, and 62,237 of them have none: for IGDB, a game with no release date has an empty status too. The same went for `statuses: [null]`.
