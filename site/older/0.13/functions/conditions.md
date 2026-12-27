# Conditions

What `where((g) => …)` can say. Each field offers the operators of its type, and `games` has filters of its own. Imported from `igdb-kit`.

In the guides: [Filtering](/guides/queries#filtering) and [Apicalypse](/guides/apicalypse).

## Numbers

| Operator | |
|---|---|
| `eq(value)` | `field = value`: equals it. |
| `ne(value)` | `field != value`: is another number, or none: rows where the field is empty match, except under `search()`. |
| `gt(value)` | `field > value`: above it. |
| `gte(value)` | `field >= value`: at least it. |
| `lt(value)` | `field < value`: below it. |
| `lte(value)` | `field <= value`: at most it. |
| `in(...values)` | `field = (a, b)`, or `field = a \| field = b` on a rating: equals any of the values. |
| `notIn(...values)` | `field != (a, b)`, or `field != a & field != b` on a rating: equals none of the values. |

## Dates

| Operator | |
|---|---|
| `eq(value)` | `field = date`: at this second; for a whole day, use `between()`. |
| `ne(value)` | `field != date`: at another second, or without a date. |
| `gt(value)` | `field > date`: after it. |
| `gte(value)` | `field >= date`: on it or after. |
| `lt(value)` | `field < date`: before it. |
| `lte(value)` | `field <= date`: on it or before. |
| `between(from, to)` | `field >= from & field < to`: on or after `from`, before `to`. |
| `in(...values)` | `field = (a, b)`: at one of these dates, to the second. |
| `notIn(...values)` | `field != (a, b)`: at none of these dates, or without a date. |

## Texts

| Operator | |
|---|---|
| `eq(value, { caseSensitive? })` | `field = "value"`, or `field ~ "value"` (the whole value, ignoring case) with `caseSensitive: false`. On a `checksum`, which IGDB compares in full only, `field = ("value")`. |
| `ne(value)` | `field != "value"`: is another text, capitals counting, or none. |
| `in(...values)` | `field = ("a", "b")`: is one of these texts, capitals counting. |
| `notIn(...values)` | `field != ("a", "b")`: is none of these texts, capitals counting, or is empty. |
| `startsWith(value, { caseSensitive? })` | `field ~ "value"*` (case-insensitive unless `caseSensitive`). |
| `endsWith(value, { caseSensitive? })` | `field ~ *"value"` (case-insensitive unless `caseSensitive`). |
| `contains(value, { caseSensitive? })` | `field ~ *"value"*` (case-insensitive unless `caseSensitive`). |

## Yes or no

| Operator | |
|---|---|
| `eq(value)` | `field = true` or `field = false`. |
| `ne(value)` | `field != true` or `field != false`. |

## Lists

| Operator | |
|---|---|
| `any(...values)` | `field = (a, b)`, or `field = ["a"] \| field = ["b"]` on texts: contains at least one of the values. |
| `all(...values)` | `field = [a, b]`: contains all of the values. |
| `none(...values)` | `field != (a, b)`, or `field != ["a"] & field != ["b"]` on texts: contains none of the values. |
| `exactly(...values)` | `field = {a, b}`: contains exactly these values, ids included. |

## Any field

| Operator | |
|---|---|
| `isNull()` | `field = null`: the field is absent. |
| `notNull()` | `field != null`: the field is present. |

## named()

```ts
named(...names: string[])
```

The relation points to one of the rows with these names, written in full: `g.platforms.named("PS5", "Nintendo Switch")`.

```ts
await igdb.games
  .where((g) => g.platforms.named("PS5", "Nintendo Switch"))
  .count(); // over 37,000
```

Case does not count, and a platform also matches by its abbreviation or alternative name. A
name that matches nothing throws a `NotFoundError` listing close names. When you know the value
as you write the code, its enum (`Platform.PlayStation5`) is checked by TypeScript and sends no
request more.

The client looks the names up before the query and filters on their ids: a reference
endpoint (platforms, genres, themes, game modes…) is read whole and cached for a day, any other
takes one cached request per name. On a reference endpoint accents do not count either, and the
client's `labels` match: with `labels: [fr]`, `g.genres.named("Jeu de rôle")`. A part in
parentheses can then name several rows: "Logo du jeu" is the three game logos of `artwork_types`.

## and()

```ts
and(...conditions)
```

Every condition must hold: Apicalypse's `a & b`.

```ts
await igdb.games
  .where((g) => and(g.rating.gte(90), g.platforms.any(Platform.PlayStation5)))
  .count();
// under 100
```

## or()

```ts
or(...conditions)
```

At least one of the conditions must hold: Apicalypse's `a | b`.

```ts
await igdb.games
  .where((g) => or(g.genres.any(Genre.Puzzle), g.themes.any(Theme.Horror)))
  .count();
// about 59,000
```

## mainGames()

```ts
mainGames({ includeUndated?, includeAdult?, includeEditions?, requireCover? })
```

Full games, as a catalog lists them: no DLC, mod, bundle or edition, nothing erotic, offline, cancelled or rumored.

```ts
await igdb.games
  .select("name")
  .search("zelda")
  .where((g) => g.mainGames())
  .limit(3);
// [{ id: 1022, name: "The Legend of Zelda" }, { id: 1025, name: "Zelda II: …" }, …]
```

These are the `MAIN_GAME_TYPES`, expansions included, without the editions (Gold, GOTY:
`version_parent`) and the Erotic theme. One in four has no release date: `includeUndated: false`
leaves those out. A game without a status, as most are, or without themes stays.

| Option | Type | |
|---|---|---|
| `includeUndated?` | `boolean` | Keep games without a release date. Default true. |
| `includeAdult?` | `boolean` | Keep games with the Erotic theme. Default false. |
| `includeEditions?` | `boolean` | Keep editions (`version_parent`): Gold, Deluxe, GOTY editions. Default false. |
| `requireCover?` | `boolean` | Only games with a cover. Default false. |

## developedBy()

```ts
developedBy(...companies: number[] | string[])
```

Games one of these companies developed (`involved_companies` with `developer`).

```ts
await igdb.games
  .select("name")
  .where((g) => g.developedBy("FromSoftware"))
  .sort("rating_count", "desc");
// [{ id: 119133, name: "Elden Ring" }, { id: 11133, name: "Dark Souls III" }, …]
```

Pass company ids, or company names matched in full, ignoring case: `developedBy("CD Projekt RED")`. A name matches one company only: "Ubisoft" is not "Ubisoft Montreal". Ids and names can't be mixed in one call.

Names are looked up in `companies` before the query is sent (one request, cached for a day), and
the query filters on their ids: IGDB takes up to 25 seconds to filter by the name of a large
company. A name that matches no company throws a `NotFoundError` listing close names.

## publishedBy()

```ts
publishedBy(...companies: number[] | string[])
```

Games one of these companies published, regional publishers included.

```ts
await igdb.games
  .where((g) => and(g.mainGames(), g.publishedBy("Nintendo")))
  .count();
// over 1,900
```

Takes ids or names.

With `developedBy()` in the same `where`, both ask for one company: for the games one made and
another published, send two queries and keep the ids they share.

## releasedIn()

```ts
releasedIn({ from?, platforms?, regions?, includeWorldwide?, statuses?, to? })
```

Games with a release date matching every option at once: `releasedIn({ platforms: Platform.PlayStation5, regions: ReleaseDateRegion.Europe, from: "2026-01-01" })`.

```ts
const january = {
  platforms: Platform.PlayStation5,
  from: "2026-01-01",
  to: "2026-02-01",
};
await igdb.games
  .select("name")
  .where((g) => and(g.mainGames(), g.releasedIn(january)));
```

Unlike `g.platforms.any()`, which lists every announced platform (cancelled ones included), it looks at actual release dates and, unless `statuses` says otherwise, leaves out cancelled and offline ones.

| Option | Type | |
|---|---|---|
| `from?` | `DateInput` | Released on or after this date: a `Date`, a `"YYYY-MM-DD"` string or Unix seconds. IGDB stores a month on its first day, a quarter on its last and a year on December 31. TBD releases have no date and never match. |
| `platforms?` | `number \| number[]` | Only releases on these platforms: `Platform` ids, one or several. |
| `regions?` | `number \| number[]` | Only releases in these regions: `ReleaseDateRegion` ids, one or several. Worldwide releases (three dates out of four) count as releases in every region unless `includeWorldwide` is false. |
| `includeWorldwide?` | `boolean` | With `regions`, also count worldwide releases. Default true. |
| `statuses?` | `number \| (number \| null)[]` | Only releases with these statuses: `ReleaseDateStatus` ids, `null` standing for "no status", which most dates have. Default: every status except Offline and Cancelled, and no status. |
| `to?` | `DateInput` | Released before this date: a `Date`, a `"YYYY-MM-DD"` string or Unix seconds. |

## supportsLanguage()

```ts
supportsLanguage(language: number | number[] | Locale, kind?: "audio" | "subtitles" | "interface")
```

Games in a language: a `Language` id or several, or a locale (`"fr-CA"`: French; `"en-GB"`: English (UK) or English).

```ts
await igdb.games
  .where((g) => and(g.mainGames(), g.supportsLanguage("fr", "audio")))
  .count();
// over 8,000
```

`kind` keeps one kind of support: `supportsLanguage("fr", "audio")` gives the games with a
French voice-over. Like the other filters made for games it holds for one `language_supports`
row: `and(g.supportsLanguage("fr", "audio"), g.supportsLanguage("fr", "subtitles"))` matches no
game.

## playableTogether()

```ts
playableTogether({ platforms?, players?, mode?, coop? })
```

Games that several people can play together, from `multiplayer_modes`, where every condition holds for one row: `playableTogether({ platforms: Platform.NintendoSwitch, players: 4, mode: "local" })` is four players on one Switch, competitive or co-op.

```ts
const party = await igdb.games
  .select("name")
  .where((g) =>
    g.playableTogether({ platforms: Platform.NintendoSwitch, players: 4 }),
  );
```

A row without a platform applies to every platform. Few games have multiplayer data, so a game left out is not single-player for sure.

| Option | Type | |
|---|---|---|
| `platforms?` | `number \| number[]` | `Platform` id, or several: rows of these platforms, and rows that apply to every platform. |
| `players?` | `number` | At least this many players. Default 2. |
| `mode?` | `"local" \| "online"` | `"local"`: on one machine (split screen, shared screen). `"online"`. Default either. |
| `coop?` | `boolean` | Co-op only, from IGDB's co-op flags and co-op player counts. Default false: co-op or competitive. |

## MAIN_GAME_TYPES

The game types of full games: main games, their remakes, remasters, ports and expanded re-releases, and expansions.

`searchAll()` and `g.mainGames()` keep these by default, and `where` takes them as `g.game_type.in(...MAIN_GAME_TYPES)`. Mods, forks, DLCs, bundles, episodes, seasons, packs and updates outnumber main games in most searches (153 mods out of 381 game hits for "zelda").
