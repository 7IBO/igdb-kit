# Popularity

IGDB measures how popular a game is in several ways: who plays it, who waits for it, what sells on Steam, what is watched on Twitch. It calls this PopScore. `popular()` ranks the games by one of these measures:

```ts
import { PopularityType } from "igdb-kit";

const trending = await igdb.games
  .select("name", "cover.image_id")
  .where((g) => g.mainGames())
  .limit(20)
  .popular(PopularityType.IGDBPlaying);

trending[0]; // { game: { id: 17269, name: "Roblox", cover: {…} }, value: 0.0073 }
```

`where()` filters the games, and `offset(20)` gives the next page. `mainGames()` leaves out DLCs and mods, and adult games too, which rank high in visits.

`value` has no unit: it compares two games within one measure.

## Which measure

| `PopularityType` | What it counts |
|---|---|
| `IGDBPlaying` | The “Playing” lists of IGDB's users: 27,000 games |
| `IGDBPlayed` | Their “Played” lists: 98,000 games |
| `IGDBWantToPlay` | Their “Want to play” lists: 108,000 games |
| `IGDBVisits` | The visits on igdb.com: 165,000 games |
| `Twitch24hrHoursWatched` | The hours watched on Twitch in a day: 19,000 games |
| `SteamGlobalTopSellers` | The sales on Steam: 8,600 games |
| `SteamMostWishlistedUpcoming` | The Steam wishlists, before the release: 4,900 games |
| `Steam24hrPeakPlayers`, `SteamPositiveReviews`, `SteamNegativeReviews`, `SteamTotalReviews` | Not updated since 25 November 2026 |

IGDB computes most of them again each day. The numbers of games are those of 23 December 2026.

The games people wait for are the most wanted among those that are not out:

```ts
const awaited = await igdb.games
  .select("name", "first_release_date")
  .where((g) => g.first_release_date.gt(new Date()))
  .limit(20)
  .popular(PopularityType.IGDBWantToPlay);
```

A filter that matches 10,000 games or fewer always gives a full page. Above that, `popular()` stops after 5,000 rows and the page can be shorter: `maxRows` reads further.

## Several measures at once

```ts
import { PopularityType } from "igdb-kit";

const top = await igdb.games
  .select("name")
  .limit(20)
  .weightedPopular({
    [PopularityType.IGDBPlaying]: 0.5,
    [PopularityType.Twitch24hrHoursWatched]: 0.5,
  });
// { game, score, values: { 3: 0.0073, 34: 0 } }[]
```

Each measure is brought to the same scale, then multiplied by its weight. `values` keeps the raw ones, with `null` for a game that IGDB does not measure there.

## What climbs, what falls

IGDB keeps today's values only. To say that a game climbs, store the ranking each day, then compare two days:

```ts
// Each day: the first 1,000 games of each measure, in 3 requests
for await (const rows of igdb.popularitySnapshot({ limit: 1000 })) {
  await db.savePopularity(rows); // { game_id, popularity_type, value, rank, calculated_at }[]
}
```

```ts
import { rankChanges } from "igdb-kit";

const before = await db.popularityOn(yesterday);
const after = await db.popularityOn(today);

const moves = rankChanges(before, after);
// { game_id, popularity_type, status, change, before: { rank, value }, after: { rank, value } }[]

const climbing = moves.filter((m) => m.status === "entered" || (m.change ?? 0) >= 10);
```

`status` is `"up"`, `"down"`, `"same"`, `"entered"` or `"left"`, and `change` the number of places gained.

Take `game_id`, `popularity_type` and `calculated_at` as the key of your table: a ranking that IGDB did not compute again is then stored once.

## Next

- [Release calendar](/guides/releases): what comes out, day by day
- [A game page](/guides/display): the cover, the date and the score of each game of the list
- [Local copy](/guides/local-copy): the games themselves in your database
