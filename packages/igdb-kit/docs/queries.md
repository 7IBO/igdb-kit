# Queries

Each of IGDB's 91 endpoints is a query on the client: `igdb.games`, `igdb.platforms`, `igdb.release_dates`. You say which fields, which rows, in what order and how many:

```ts
import { Platform } from "igdb-kit";

const games = await igdb.games
  .select("name", "cover.image_id")
  .where((g) => g.platforms.any(Platform.PlayStation5))
  .sort("total_rating_count", "desc")
  .limit(20);
```

Nothing is sent before `await`. The [API reference](https://igdb-kit.7ibo.dev/reference) lists the endpoints and their fields, and [igdb.md](../igdb.md) holds them in one file.

## Selecting fields

`select()` takes the fields to read, and the type of the answer follows:

| Field | In the answer |
|---|---|
| `"name"` | `name?: string` |
| `"cover"` | `cover?: number`, the id of a row of `covers` |
| `"cover.image_id"` | `cover?: { id: number; image_id?: string }` |
| `"involved_companies.company.name"` | each company, with its name |
| `"platforms.*"` | each platform, with all its fields |
| `"*"` | all the fields of the game, its relations as ids |

A dot follows a relation to another endpoint, in the same request. Every field but `id` can be missing, since IGDB leaves out what it does not know: hence the `?`.

`exclude()` takes some fields away:

```ts
const games = await igdb.games
  .select("*", "cover.*")
  .exclude("summary", "storyline", "cover.url");
```

To use the same fields in several places, name them once. `ResultOf` gives the type of a row, for the props of a component:

```ts
import { defineSelection, type ResultOf } from "igdb-kit";

const gameCard = defineSelection("games", "name", "cover.image_id");
type GameCard = ResultOf<typeof gameCard>; // { id: number; name?: string; cover?: {…} }

const cards = await igdb.games.select(...gameCard).limit(20);
```

## Filtering

`where()` keeps the rows that match a condition. For games:

| Games | Condition |
|---|---|
| with a score of 80 or more | `g.total_rating.gte(80)` |
| with zelda in their name | `g.name.contains("zelda")` |
| on PS5 or Xbox Series | `g.platforms.any(Platform.PlayStation5, Platform.XboxSeriesXS)` |
| on both | `g.platforms.all(Platform.PlayStation5, Platform.XboxSeriesXS)` |
| on neither | `g.platforms.none(Platform.PlayStation5, Platform.XboxSeriesXS)` |
| without a cover | `g.cover.isNull()` |
| first released in 2026 | `g.first_release_date.between("2026-01-01", "2027-01-01")` |

`and()` and `or()` join several:

```ts
import { and, GameType, Platform, Theme } from "igdb-kit";

const games = await igdb.games
  .select("name", "first_release_date")
  .where((g) =>
    and(
      g.game_type.in(GameType.MainGame, GameType.Remake, GameType.Remaster),
      g.version_parent.isNull(), // no Gold or GOTY edition
      g.platforms.any(Platform.PlayStation5, Platform.PCMicrosoftWindows),
      g.themes.none(Theme.Erotic),
    ),
  );
```

Your editor lists the operators of a field after its dot. All of them are in [Conditions](../functions.md#conditions).

### By name

`Platform.PlayStation5` or `Genre.Adventure`: igdb-kit names IGDB's fixed values ([Enums](../functions.md#enums)). For the others (companies, franchises, keywords), or for a name that a visitor typed, there is `named()`:

```ts
igdb.games.where((g) => g.platforms.named("PS5", "Nintendo Switch"));
igdb.games.where((g) => g.franchises.named("The Witcher"));
```

igdb-kit asks IGDB for the id, keeps it for a day, and filters on it. The name is a whole one, whatever its capitals and accents. When nothing has it, a `NotFoundError` suggests the closest: `No franchise named "The Witchr". Did you mean "The Witcher"?`

### Filters made for games

| Filter | Keeps |
|---|---|
| `g.mainGames()` | full games, and expansions such as Blood and Wine: no DLC, mod, bundle or edition, no erotic game, and none that is cancelled, offline or only a rumor |
| `g.developedBy("FromSoftware")` | the games of a studio, by its whole name or its id |
| `g.publishedBy("Nintendo")` | the games of a publisher |
| `g.releasedIn({ platforms: Platform.PlayStation5, from: "2026-01-01" })` | those released on a platform, in a region, between two dates |
| `g.supportsLanguage("fr", "audio")` | those with French voices |
| `g.playableTogether({ players: 4, mode: "local" })` | those four people play on one screen |

### Dates

IGDB counts dates in seconds. igdb-kit takes a `Date`, a text such as `"2026-01-01"`, or these seconds. `toDate()` turns the date of a row into a `Date`:

```ts
import { toDate } from "igdb-kit";

const upcoming = await igdb.release_dates
  .select("date", "human", "game.name")
  .where((r) => r.date.gte(new Date()))
  .sort("date", "asc");

const dates = upcoming.map((r) => r.date && toDate(r.date));
```

### Traps

- **Two conditions on the same relation hold for one row.** `and(g.developedBy("FromSoftware"), g.publishedBy("Bandai Namco Entertainment"))` looks for one company that is both. It finds nothing, not even Dark Souls, which has a row for each: send two queries, and keep the games they share.
- **A name two relations away is slow.** A filter on `involved_companies.company.name` took from 2 to 27 seconds, when IGDB gives up. `developedBy()` and `named()` look the id up first, then filter on it.
- **After a relation, `ne()` looks for one that differs.** `g.genres.slug.ne("shooter")` keeps a shooter that has a second genre. To leave shooters out, write `g.genres.none(Genre.Shooter)`.
- **IGDB filters on whole numbers.** `g.rating.gte(89.5)` is refused: filter on 89, then compare the rows.

## Order and number

`sort()` takes one field of the endpoint itself. For the best games, leave out those with few votes:

```ts
import { and } from "igdb-kit";

const best = await igdb.games
  .select("name", "total_rating")
  .where((g) => and(g.mainGames(), g.total_rating_count.gte(500)))
  .sort("total_rating", "desc")
  .limit(20);
```

Without `limit()`, an answer has 10 rows; 500 is the most. `offset(20)` skips the first 20.

## Reading results

What ends the query says what you get:

| End | Answer |
|---|---|
| `await` alone | the rows |
| `.first()` | the first one, or `null` |
| `.findById(1942)` | the one with this id, or `null` |
| `.findByIds(ids)` | those with these ids, in the same order, even thousands |
| `.count()` | how many match |
| `.withCount()` | a page, with the total: `{ data, total, hasMore }` |
| `.iterate()` | all of them, one by one, for a loop |

```ts
import { Platform } from "igdb-kit";

const onPS5 = igdb.games
  .select("name")
  .where((g) => g.platforms.any(Platform.PlayStation5));

const { data, total } = await onPS5.limit(20).withCount(); // the first page
for await (const game of onPS5.iterate()) console.log(game.name); // every game
```

`search("zelda")` goes in the query too, on games, platforms, characters, collections and themes. For a search box, start from [Finding games](finding-games.md).

## Next

- [Finding games](finding-games.md): a search box, Steam ids, the titles of a store
- [Linked data](linked-data.md): the covers, the dates or the DLCs of many games at once
- [Limits, errors and cache](client.md): queries sent together, answers kept
