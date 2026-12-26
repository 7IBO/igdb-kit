---
"igdb-kit": minor
---

The types refuse an enum of another table, such as `Genre.Shooter` in a filter on platforms.

`Genre.Shooter` is 5, and so is `Platform.Wii`: `g.platforms.any(Genre.Shooter)` gave the games on Wii. `Region.Europe` is 4, New Zealand's number in `ReleaseDateRegion`: `releasedIn({ regions: Region.Europe })` read New Zealand's dates. Neither compiles now. The same goes for the functions of `igdb-kit/game` and the labels of `igdb-kit/i18n`.

Any number still goes there: the id of a row, or one that IGDB added since. Nothing changes when the code runs.

`PlatformId`, `GenreId` and the like are the types of these ids, for your own functions. A list of them now takes any number too: `[GameType.DLC, GameType.Season].includes(type)` compiles, where TypeScript refused `type`.

Breaking changes, in types only:

- An enum of another table no longer compiles where an id goes. The message names the one to use: `PlatformId` is the type of `Platform`.
