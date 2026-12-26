---
"igdb-kit": minor
---

The types refuse an enum of another table, such as `Genre.Shooter` in a filter on platforms.

`Genre.Shooter` is 5, and so is `Platform.Wii`: `g.platforms.any(Genre.Shooter)` gave the games on Wii. `Region.Europe` is 4, New Zealand's number in `ReleaseDateRegion`: `releasedIn({ regions: Region.Europe })` read New Zealand's dates. Neither compiles now. The same goes for `findById()`, the functions of `igdb-kit/game` and the labels of `igdb-kit/i18n`.

A number still goes everywhere, such as the id of a row, or of one that IGDB added since. Nothing changes when the code runs.

Not checked: the id of a table without constants, such as a game's or a company's; the ids given to `sync()`; the keys of `weightedPopular()`; `gt()`, `gte()`, `lt()` and `lte()`; a list that also holds a value typed `number`, as in `platforms: [id, Genre.Shooter]`; and a list written inside the filter of an `id`, as in `p.id.in(...[5, Genre.Shooter])`.

`PlatformId`, `GenreId` and the like are the types of these ids, for your own functions. `PlatformId` takes a constant of `Platform` or a value typed `number`, and `IdOf<Platform>` any number written in the code too.

A list of constants takes a value typed `number`: `[GameType.DLC, GameType.Season].includes(type)` compiles, where TypeScript refused `type`.

Breaking changes, in types only:

- An enum of another table no longer compiles for an id that has its own, such as a platform's or a region's. The message names the table: `IdOf<Platform>` takes `Platform.PlayStation5`.
- Neither does an enum of your own there. Use igdb-kit's, or `Number(Mine.PS5)`.
- A `switch` that mixes numbers and constants is no longer seen as complete, such as one over `167 | 169` with `Platform.PlayStation5` and `Platform.XboxSeriesXS` as its cases, or the other way round. Use constants on both sides: their type is `PlatformId.PlayStation5 | PlatformId.XboxSeriesXS`.
- A function of your own that takes two ids of one type, `<T extends number>(a: T, b: T)`, refuses a constant beside a number written in the code. Say the type: `pick<number>(Platform.PlayStation5, 6)`.
- Two versions of igdb-kit in one project may refuse each other's constants. Keep one, or pass `Number(Platform.PlayStation5)`.
