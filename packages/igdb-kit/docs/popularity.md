# Popularity

- [`popular()`](#popular): games ranked by one PopScore metric
- [`weightedPopular()`](#weightedpopular): games ranked by several metrics at once
- [`popularitySnapshot()`](#popularitysnapshot): rows to store, to build a history
- [`rankChanges()`](#rankchanges): what rose, fell, entered or left between two snapshots

## popular()

`popular()` ranks games by one of IGDB's PopScore metrics and returns them in that order with their score. The query's fields and filters apply to the games, and its `limit` (10 by default) and `offset` pick the page of the ranking; `sort` throws, since the ranking sets the order:

```ts
import { GameType, PopularityType, Theme } from "igdb-kit";

const trending = await igdb.games
  .select("name", "cover.image_id")
  .where((g) => g.game_type.eq(GameType.MainGame))
  .limit(20)
  .popular(PopularityType.IGDBPlaying);                  // { game, value }[]
const next = await igdb.games.limit(20).offset(20).popular(PopularityType.IGDBPlaying);
```

The metrics are `IGDBVisits`, `IGDBWantToPlay`, `IGDBPlaying` and `IGDBPlayed`, plus Steam (`Steam24hrPeakPlayers`, `SteamGlobalTopSellers`, `SteamMostWishlistedUpcoming`…) and `Twitch24hrHoursWatched`.

Popularity rows are read 500 at a time until enough games pass the filter. The games a filter matches are counted along with the first page: if it falls short and they are at most 10,000, their own rows are read instead, which gives the exact ranking in a few requests (the 20 most visited games released only on Switch 2 take 4 requests, where reading rows in value order found 14 of them in 20). Above 10,000 games, reading stops after `maxRows` rows (5000 by default, or the rows up to a deeper page), and the list is then shorter than the page if those rows did not hold enough of the games. Pass `incomplete: "throw"` to get a `QueryError` instead, which says how many games it found:

```ts
import { PopularityType, Theme } from "igdb-kit";

const page = await igdb.games
  .where((g) => g.themes.any(Theme.Horror))
  .limit(20)
  .popular(PopularityType.IGDBVisits, { maxRows: 20_000, incomplete: "throw" });
```

## weightedPopular()

`weightedPopular()` ranks by several metrics at once, paged the same way. Their scales differ by orders of magnitude (IGDB visits top at 0.005, Steam peak players at 0.19), so each is divided by its top value before weighting:

```ts
import { PopularityType } from "igdb-kit";

const top = await igdb.games
  .select("name")
  .limit(20)
  .weightedPopular({ [PopularityType.IGDBWantToPlay]: 0.5, [PopularityType.Steam24hrPeakPlayers]: 0.5 });
// { game, score, values: { 2: 0.0019, 5: null } }[]
```

`values` holds each metric's raw value, and `null` when IGDB has no row for the game: a third of the 500 most played games have no Steam row, which is not the same as a measured 0. Such a game scores 0 for that metric. Negative weights lower a score (`SteamNegativeReviews: -0.2`).

Each round reads 500 rows per positively weighted metric, then the other metrics and the games of the new ids, in about 2 multiqueries; it stops as soon as no unread game can enter the top, usually after one round. As with `popular()`, the games a filter matches are counted during the first round: if it does not settle the top and they are at most 10,000, their own rows are scored instead. Otherwise, without a filter too, each metric stops after `maxRows` rows (5000 by default), and a game not read could then still belong in the top, such as one that ranks high in several metrics without leading any of them: `incomplete: "throw"` throws in that case.

## popularitySnapshot()

IGDB keeps only the latest value of each game and metric, so a trend needs your own history. `popularitySnapshot()` returns rows ready to store, one ranked array per metric:

```ts
for await (const rows of igdb.popularitySnapshot({ limit: 1000 })) {
  await db.insertPopularity(rows); // { game_id, popularity_type, value, rank, calculated_at, external_popularity_source }[]
}
```

A metric IGDB returns no rows for is left out, which happened to Steam's for a while on two mornings. Key the history on `game_id`, `popularity_type` and `calculated_at`: each metric is recomputed on its own schedule (IGDB's daily, Steam's and Twitch's on other days), so running a snapshot twice the same day stores nothing new. A metric can also go weeks without one: Steam's peak players and reviews had not been recomputed since 25 November when checked on 9 December 2026.

`limit` reads the 1000 most popular rows of each of the 11 metrics in 3 requests. Without it, every row (about 700,000) is read in id order: the metrics are counted, then each one's pages are requested at once, two metrics at a time, for about 145 multiqueries and 40 seconds at the default rate limit. Three metrics are held in memory at most. `types` picks the metrics.

## rankChanges()

`rankChanges(before, after)` compares two stored snapshots, such as yesterday's and today's, and sends no request. It reads `game_id`, `popularity_type`, `rank` and `value` of each row, as numbers (convert a `bigint` or `numeric` column, which `pg` reads as a string), and returns one entry per game and metric:

```ts
import { PopularityType, rankChanges } from "igdb-kit";

const moves = rankChanges(await db.popularityOn(yesterday), await db.popularityOn(today));
// { game_id, popularity_type, status, change, before: { rank, value } | null, after: { rank, value } | null }[]
const risers = moves
  .filter((m) => m.popularity_type === PopularityType.IGDBPlaying)
  .filter((m) => m.status === "entered" || (m.change ?? 0) >= 10); // a game entering the stored top has no change
```

`status` is `"up"`, `"down"` or `"same"` for a game in both snapshots, with `change` the places gained (5 for a game from 12th to 7th, negative for a fall). It is `"entered"` or `"left"` for a game in one of them, with `change` null: for snapshots read with `limit`, that means it entered or left the stored top, not IGDB's ranking. Entries come metric by metric, in the order of `after`, ranked by their rank in `after`, then the games that left by their rank in `before`.

Each side should hold one computation per metric: yesterday's snapshot is the latest `calculated_at` of each metric up to yesterday. A game repeated for one metric keeps its first row. A metric found in only one snapshot is left out, rather than every one of its games seeming to enter or leave: IGDB sometimes returns no rows for a metric (see above). Since each metric is recomputed on its own schedule, compare snapshots of different `calculated_at` for a metric to see a move; two snapshots of the same computation show every game as `"same"`. Tied values share a rank (1, 2, 2, 4), so a game can move a place when others tie or untie around it.
