# Queries on games

What `igdb.games` has on top of the other queries. Imported from `igdb-kit`.

In the guides: [Linked data](/guides/linked-data), [Finding games](/guides/finding-games) and [Popularity](/guides/popularity).

## popular()

```ts
popular(type: number, { maxRows?, incomplete? })
```

The most popular games by one PopScore type, such as `PopularityType.IGDBPlaying` or `PopularityType.SteamGlobalTopSellers`, each with its score.

```ts
const trending = await igdb.games
  .select("name")
  .limit(10)
  .popular(PopularityType.IGDBPlaying);
trending[0]; // { game: { id: 17269, name: "Roblox" }, value: 0.0073 }
```

The query's fields and `where` apply to the games, its `limit` (10 by default) and `offset`
pick the page of the ranking, and `sort` throws.

| Option | Type | |
|---|---|---|
| `maxRows?` | `number` | Stop after reading this many popularity rows when a `where` leaves most games out. Default 5000; a deeper page reads at least the rows up to it. It does not apply when the `where` matches 10,000 games or fewer: their own rows are read instead. |
| `incomplete?` | `"partial" \| "throw"` | When reading stops at `maxRows` with fewer games than the page needs: `"partial"` (default) returns the games found, `"throw"` throws a `QueryError` that says how many it found. |

**Returns** an array of objects:

| Key | Type | |
|---|---|---|
| `game` |  | The game as selected. |
| `value` | `number` | Its PopScore, to compare within one type only. |

How it reads: popularity rows come 500 at a time, until enough games match or `maxRows` rows
were read. When the first page is not enough and the `where` matches 10,000 games or fewer,
their own rows are read instead, which is exact and takes a few requests. With more than
10,000, the list can be shorter than the page: `incomplete: "throw"` makes it throw instead.

## weightedPopular()

```ts
weightedPopular(weights, { maxRows?, incomplete? })
```

The most popular games by a mix of PopScore types, each with its weight.

```ts
const [top] = await igdb.games
  .select("name")
  .limit(10)
  .weightedPopular({
    [PopularityType.IGDBWantToPlay]: 0.6,
    [PopularityType.IGDBPlaying]: 0.4,
  });
top; // { game: { id: 52189, name: "Grand Theft Auto VI" }, score, values }
```

Each type is scaled by its top value before it is weighted. A game without a row in a type
counts for 0 there, and has `null` in `values`. A negative weight lowers a score. The query's
fields and `where` apply to the games, its `limit` (10 by default) and `offset` pick the page,
and `sort` throws.

| Option | Type | |
|---|---|---|
| `maxRows?` | `number` | Stop after reading this many rows of each type, even if the ranking is not settled. Default 5000; a deeper page reads at least the rows up to it. It does not apply when a `where` matches 10,000 games or fewer and their own rows are read instead. |
| `incomplete?` | `"partial" \| "throw"` | When a type stops at `maxRows` before the ranking is settled, so that a game not read could still enter the page: `"partial"` (default) returns the best games found, `"throw"` throws a `QueryError`. |

**Returns** `WeightedPopular[]`:

| Key | Type | |
|---|---|---|
| `game` |  | The game as selected. |
| `score` | `number` | Sum of `weight × value / top value of the type`: each type is scaled to 0..1 before weighting, since their values differ by orders of magnitude (IGDB visits top at 0.005, Steam peak players at 0.19). |
| `values` | `Record<number, number \| null>` | The raw value of each weighted type. `null` when IGDB has no row for the game in that type (a game not on Steam, or too obscure to be tracked), which scores 0 but is not a measured 0. |

How it reads: each round takes 500 rows per type with a positive weight, then the other types
and the games of the new ids, about 2 multiqueries. It stops once no unread game can enter the
page. When the first round does not settle the top and the `where` matches 10,000 games or
fewer, their own rows are scored instead. Otherwise a type stops after `maxRows` rows, and the
top may not be settled: `incomplete: "throw"` then makes it throw.

## releases()

```ts
releases(options)
```

The release calendar of a window: one entry per game released in it, with its most precise release and every release in the window.

```ts
const january = await igdb.games
  .select("name")
  .where((g) => g.mainGames())
  .releases({
    from: "2027-01-01",
    to: "2027-02-01",
    platforms: Platform.PlayStation5,
  });
january[0];
// { game: { … }, release: { precision: "month", human: "Jan 2027", … }, releases: […] }
```

A date IGDB knows only by its month, quarter or year (`Q4 2026`) has that `precision`, and is
included when its whole period is in the window: `match: "overlap"` takes every period that
overlaps it. The query's fields and `where` apply to the games; its `limit` and `offset`, when
set, page the entries, and `sort` throws.

It takes 1 + `ceil(dates / 500)` requests, batched, plus `ceil(games / 500)`.

| Option | Type | |
|---|---|---|
| `from` | `DateInput` | Start of the window, inclusive: a `Date`, a `"YYYY-MM-DD"` string or Unix seconds. Release dates are calendar days stored at 00:00 UTC, so the window is in UTC days: `from` is rounded down to its UTC day. |
| `to` | `DateInput` | End of the window, exclusive, rounded up to a UTC day: `"2026-11-01"` ends with October 31st. |
| `precision?` | `("year" \| "day" \| "month" \| "quarter" \| "tbd")[]` | Which precisions to include. `tbd` releases have no date, so they are included whatever the window. Default: every precision except `tbd`. |
| `match?` | `"within" \| "overlap"` | When a release known by its month, quarter or year is in the window: `"within"` (default) when its whole period is (`Q4 2026` in October to December, not in October alone), `"overlap"` when a part of it is (`2026` in every window of 2026). |
| `maxRows?` | `number` | Throw instead of reading more than this many release dates. Default 10,000 (21 requests at most). |
| `platforms?` | `number \| number[]` | Only releases on these platforms: `Platform` ids, one or several. |
| `regions?` | `number \| number[]` | Only releases in these regions: `ReleaseDateRegion` ids, one or several. Worldwide releases (three dates out of four) count as releases in every region unless `includeWorldwide` is false. |
| `includeWorldwide?` | `boolean` | With `regions`, also count worldwide releases. Default true. |
| `statuses?` | `number \| (number \| null)[]` | Only releases with these statuses: `ReleaseDateStatus` ids, `null` standing for "no status", which most dates have. Default: every status except Offline and Cancelled, and no status. |

**Returns** `ReleaseCalendarEntry[]`:

| Key | Type | |
|---|---|---|
| `game` |  | The game as selected. |
| `release` | `CalendarRelease` | The release that places the game in the calendar: the most precise one, then the earliest. |
| `releases` | `CalendarRelease[]` | Every release of the game in the window (platforms, regions, statuses), earliest first. |

## family()

```ts
family(id: number)
```

A game and every game related to it, in one request: its parent, its editions, its DLCs and remakes, its bundles, its series.

```ts
const family = await igdb.games.select("name", "cover.image_id").family(1942);
// { game, parent, editions, children, bundles, contents, series }
```

Every game comes with the fields of this query, and the lists are in release order, undated
games last. A child has its `relation` to the game: `"dlc"`, `"expansion"`, `"mod"`... Null when
the game does not exist. `where`, `search`, `sort`, `limit` and `offset` throw: the family is
read whole.

**Returns** `GameFamily | null`:

| Key | Type | |
|---|---|---|
| `game` |  | The game as selected. |
| `parent` | `{ id, relation, title } \| null` | The game this one belongs to, by id: an `edition` of it (`version_parent`), or a DLC, mod, remake, port... of it (`parent_game` with `game_type`). Null for a standalone game. Its own family is one more `family()` call. |
| `editions` | `array` | Its editions (Gold, GOTY, Complete...): the games whose `version_parent` it is. |
| `children` | `{ game, relation }[]` | Every game whose `parent_game` it is, with the relation its `game_type` gives: DLCs, expansions, remakes, ports, and the mods, episodes, seasons, packs and updates that no field of the game lists. |
| `bundles` | `array` | The bundles that contain it. |
| `contents` | `array` | The games it contains, when it is a bundle. |
| `series` | `{ collection, games }[]` | The series (`collections`) it is in, each with all its games. |

It also finds what no field of the game lists: every game whose `parent_game` it is (mods,
episodes, seasons, packs and updates among them), the games it contains when it is a bundle,
and all the games of its series. One multiquery of six blocks; a list of more than 500 games
takes more pages.

## series()

```ts
series(collectionId: number, { subseries?, spinoffs? })
```

The games of a series (`collections`), such as The Legend of Zelda, 106, in release order, each with the series it is in and whether it is a spin-off.

```ts
const zelda = await igdb.games
  .select("name", "first_release_date")
  .series(106, { subseries: true });
zelda[0]; // { game: { … }, collection: { id: 106, name: "The Legend of Zelda" }, spinoff: false }
```

`subseries` adds the games of its sub-series and story arcs; `spinoffs: false` leaves spin-offs
out. A series is the editorial line of games; a franchise (`g.franchises`) is a wider universe
that also holds editions, packs and crossovers.

Every game comes with the fields of this query, and undated games are last. `where`, `search`,
`sort`, `limit` and `offset` throw.

| Option | Type | |
|---|---|---|
| `subseries?` | `boolean` | Also the games of its sub-series and story arcs, at every depth (`collection_relations`, read once and cached for a day). Default false. |
| `spinoffs?` | `boolean` | Keep spin-offs: spin-off members and, with `subseries`, spin-off series. Default true. |

**Returns** `SeriesGame[]`:

| Key | Type | |
|---|---|---|
| `game` |  | The game as selected. |
| `collection` | `{ id, name }` | The series or sub-series the game is in. |
| `spinoff` | `boolean` | Whether it is a spin-off: a spin-off member, or in a spin-off series. |

## catalog()

```ts
catalog(companyId: number, { roles?, includeSubsidiaries? })
```

The games of a company, each with its roles in it: `developer`, `publisher`, `porting`, `supporting`.

```ts
const fromSoftware = await igdb.games
  .select("name")
  .catalog(1012, { roles: ["developer"] });
fromSoftware[0];
// { game: { id: 7422, name: "King's Field" }, roles: ["developer"], companies: [1012] }
```

Read from `involved_companies` in one pass: about ten times faster than the filters
`developedBy()` and `publishedBy()`. `roles` keeps the games where the company had one of them.
`includeSubsidiaries` adds its subsidiaries at every depth (`companies.parent`), and
`companies` then says which of them worked on each game.

| Option | Type | |
|---|---|---|
| `roles?` | `("developer" \| "publisher" \| "porting" \| "supporting")[]` | The roles that put a game in the catalog. Default all four. |
| `includeSubsidiaries?` | `boolean` | Also the games of its subsidiaries, at every depth (`companies.parent`). Default false. |

**Returns** `CatalogGame[]`:

| Key | Type | |
|---|---|---|
| `game` |  | The game as selected. |
| `roles` | `("developer" \| "publisher" \| "porting" \| "supporting")[]` | The roles the companies had in it, among those asked for. |
| `companies` | `number[]` | The companies involved in it: the company, or its subsidiaries. |

In release order, undated games last. Every game comes with the fields of this query; `where`,
`search`, `sort`, `limit` and `offset` throw. A company that was renamed or merged
(`changed_company_id`) keeps its own games.

## match()

```ts
match({ name, platforms?, year?, minScore? })
```

The games a title from a store, a launcher or a list may be, best first, each with a score from 0 to 1 and the title that matched.

```ts
const [best] = await igdb.games
  .select("name")
  .match({ name: "DARK SOULS™ III", platforms: ["PS4"], year: 2016 });
// { game: { id: 11133, name: "Dark Souls III" }, score: 1, title: "Dark Souls III", matched: "name" }
```

It is for the games IGDB does not link to a store id, such as many PlayStation and Xbox titles:
with an id, use `findByExternalIds()`. A score of 1 is a sure match, unless the next candidate
also has it: remakes and ports often share a name, which `platforms` and `year` tell apart.

| Option | Type | |
|---|---|---|
| `name` | `string` | The title as a store or a list writes it: "DARK SOULS™ III", "Pokémon Épée", "NieR:Automata". |
| `platforms?` | `number \| string \| (number \| string)[]` | Platforms the game is on, by id (`Platform.PlayStation5`) or by name, abbreviation or alternative name ("PS5", "Nintendo Switch"). Games released on none of them score lower. |
| `year?` | `number` | The year it came out, on `platforms` when given. Games released in another year score lower. |
| `minScore?` | `number` | Lowest score returned, 0 to 1. Default 0.5. |

**Returns** `GameMatch[]`:

| Key | Type | |
|---|---|---|
| `game` |  | The game as selected. |
| `score` | `number` | 0 to 1. 1: the title is the game's name and the platforms and year, when given, agree. 0.97: it is one of its alternative or localized titles. 0.95: the name without an edition or platform ("GOTY Edition", "PS5 Version"). Below 0.9, the title only resembles it. Times 0.7 when the game is on none of the platforms, 0.9 or 0.6 when it came out a year or more apart, 0.9 when IGDB lacks the platforms or dates, 0.9 for mods, forks and updates. |
| `title` | `string` | The title that matched: the game's name, or one of its alternative or localized titles. |
| `matched` | `"name" \| "alternative_name" \| "localized_name"` | Which of its names the title was matched on. |

It looks in names, alternative names and localized titles. Trademark signs, punctuation,
accents and case do not count (kana keep their voicing marks: ガ is not カ), "VII" reads as "7",
and the title is also tried without its edition or platform label (`" - GOTY Edition"`,
`"PS5 Version"`). Equal scores go to full games before DLCs and packs, to games before their
editions, then to the most rated.

The query's fields and `where` apply to the candidates and its `limit` (5 by default) caps
them; `sort`, `search` and `offset` throw. Two to four requests, one fewer when the query has
no `where` and selects only `name`, `game_type`, `version_parent`, `first_release_date`,
`platforms` or `total_rating_count`.

## findByExternalIds()

```ts
findByExternalIds(source: number, uids: (string | number)[])
```

The games behind store ids, such as Steam app ids, as a map from each id found to its game.

```ts
const { Steam } = ExternalGameSource;
const games = await igdb.games
  .select("name")
  .findByExternalIds(Steam, ["292030"]);
games.get("292030"); // { id: 1942, name: "The Witcher 3: Wild Hunt" }
```

An id IGDB does not know is missing from the map, and so is an id whose game the query's
`where` leaves out. Give any number of ids, as texts or numbers: they are read 100 at a time,
grouped in as few requests as IGDB allows.

**Returns** a `Map` from each id found to its game.

A Microsoft Store product is under `Microsoft` or, for some games such as Hollow Knight:
Silksong, only under `XboxGamePassUltimateCloud`: look it up in both. An Xbox 360 game's uuid
is under `XboxMarketplace` as it is, and under `Microsoft` after `"xbox360"`. PlayStation ids
are the store's concepts, under `PlaystationStoreUS`.

## rankChanges()

```ts
rankChanges(before, after)
```

The moves of each PopScore ranking between two snapshots of `popularitySnapshot()`: the games that went up or down, entered or left.

```ts
const before = [{ popularity_type: 1, game_id: 1942, rank: 3, value: 0.004 }];
const after = [{ popularity_type: 1, game_id: 1942, rank: 1, value: 0.006 }];
rankChanges(before, after); // [{ game_id: 1942, status: "up", change: 2, … }]
```

One entry per game and type, in the order of `after`, then the games that left, in the order of
`before`. A type found in only one snapshot is left out: IGDB sometimes returns no rows for a
type, and every game would seem to enter or leave.

**Returns** `RankChange[]`:

| Key | Type | |
|---|---|---|
| `game_id` | `number` | The game's id. |
| `popularity_type` | `number` | The ranking it moved in: a `PopularityType` id. |
| `status` | `"entered" \| "up" \| "down" \| "same" \| "left"` | `"entered"`: in the `after` snapshot only; `"left"`: in the `before` snapshot only. With a snapshot read with `limit`, that is the stored top, not the whole ranking. |
| `change` | `number \| null` | Places gained: positive for a rise, negative for a fall, 0 for none, null when entered or left. |
| `before` | `{ rank, value } \| null` | Its place and value in the first snapshot, null when it entered. |
| `after` | `{ rank, value } \| null` | Its place and value in the second snapshot, null when it left. |

Give one computation per type on each side: for yesterday, the rows of the latest `calculated_at`
of each type up to yesterday. Two sides that hold the same computation show every game as
`"same"`. Equal values share a rank (1, 2, 2, 4), so a game can move a place when others tie
around it. Of a game repeated in a type, the first row counts. Numbers must be numbers: `pg`
reads a `bigint` or `numeric` column as a string.
