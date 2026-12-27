---
"igdb-kit": minor
---

`releasedIn()` without a platform, a region or a date leaves out the games that have no release date.

For IGDB, a game with no release date has an empty status too, which is what `releasedIn()` asks for by default.

Breaking changes:

- `g.releasedIn({})` and `g.releasedIn({ statuses: [null] })` gave 395,629 games, and 62,237 of them have no date: they now give the others. For every game, leave the filter out.
