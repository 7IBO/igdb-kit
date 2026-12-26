# Release dates

From the `release_dates` of a game to the date a page shows. Imported from `igdb-kit/game`, but `toDate()` and `toUnix()` from `igdb-kit`.

In the guides: [The date](/guides/display#the-date) and [Release calendar](/guides/releases).

## releaseDate()

```ts
releaseDate(game, { region?, locale?, platform?, statuses?, fallback? })
```

The release date to show for a game, with its precision and status.

```ts
const game = await igdb.games
  .select("name", "release_dates.*")
  .findByIdOrThrow(1942);
releaseDate(game, { locale: "fr-FR", platform: Platform.NintendoSwitch });
// { precision: "day", start, year: 2021, month: 1, day: 28, status: 6, region: 8, match: "worldwide", ... }
```

| Defense of the Ancients | Gives | |
|---|---|---|
| `first_release_date` as a date | Dec 31, 2003 | how IGDB stores a year alone |
| `releaseDate(game)?.human` | 2003 | only the year is known |

It picks among the game's `release_dates`: the requested region or worldwide, then the best
status (a full release before early access), a date before TBD, the region before worldwide, then
the earliest. Offline and Cancelled dates are left out unless `statuses` asks for them. Null when
no row is left, as for a cancelled game.

| Option | Type | |
|---|---|---|
| `region?` | `number` | `ReleaseDateRegion` id. Rows of that region come first, then worldwide ones, unless the region's date is a later port's. |
| `locale?` | `Locale` | The visitor's locale, such as `"fr-FR"`, when `region` is not given: its country picks the region, as `resolveLocale()` does. A locale without a country takes its likely one (`"fr"`: France), and a country outside IGDB's regions asks for none. |
| `platform?` | `number` | `Platform` id. Only rows of that platform are considered. |
| `statuses?` | `number \| (number \| null)[] \| "all"` | The `ReleaseDateStatus` ids to consider, `null` standing for "no status", or `"all"`. Default: all but Offline and Cancelled, which are not releases. The best status wins: full release or none first, then compatibility releases, early and advanced access, beta and alpha, and offline or cancelled last. |
| `fallback?` | `boolean` | Use another region when neither the requested one nor worldwide has a row. Default true. |

**Select its fields** with `...releaseDateFields()`: `release_dates.date`, `release_dates.date_format`, `release_dates.release_region`, `release_dates.platform`, `release_dates.status`, `release_dates.human`, `release_dates.y`, `release_dates.m`.

**Returns** `GameRelease | null`:

| Key | Type | |
|---|---|---|
| `match` | `"exact" \| "worldwide" \| "other_region" \| "any_region"` | How the date answers the region asked for. |
| `row` |  | The `release_dates` row as selected. |
| `precision` | `"day" \| "month" \| "quarter" \| "year" \| "tbd"` | What IGDB knows of the date: the day, or only its month, quarter or year; `tbd` when nothing. |
| `start` | `Date \| null` | First day of the period, at 00:00 UTC (the day itself for `day`). `null` when `tbd`. |
| `end` | `Date \| null` | First day after the period, at 00:00 UTC (exclusive). `null` when `tbd`. |
| `year` | `number \| null` | `null` when `tbd`. |
| `quarter` | `number \| null` | 1 to 4, for precision `quarter`. |
| `month` | `number \| null` | 1 to 12, for precision `day` and `month`. |
| `day` | `number \| null` | 1 to 31, for precision `day`. |
| `human` | `string \| null` | IGDB's English label, when selected: `"Oct 20, 2026"`, `"Oct 2026"`, `"Q4 2026"`, `"2026"`, `"TBD"`. |
| `platform` | `number \| null` | `Platform` id. |
| `region` | `number \| null` | `ReleaseDateRegion` id; `ReleaseDateRegion.Worldwide` (8) for three dates out of four. |
| `status` | `number \| null` | `ReleaseDateStatus` id (Full Release, Early Access, Advanced Access…). `null` when IGDB has none, which is the case of most dates: the status is unknown, not "not released". |

The region's date gives way to the worldwide one of another platform when it is not the launch:
its platform came more than two weeks later everywhere (a port), or it comes more than 90 days
later. The Witcher 2, out on PC in May 2011, only has a European date for the Xbox 360, in April
2012. Japan, China, Korea and Asia, where games often launch months later, keep theirs in the
second case.

Periods are compared by their end, so a precise date wins over the month or year that contains it
("Mar 04, 1991" over "1991"), where IGDB's `first_release_date` takes the period's stored
timestamp.

## releasesByPlatform()

```ts
releasesByPlatform(game, { region?, locale?, statuses?, fallback? })
```

One release per platform, chosen as `releaseDate()` does, sorted by date (TBD last).

```ts
const game = await igdb.games
  .select(...releaseDateFields())
  .findByIdOrThrow(1942);
releasesByPlatform(game).map((r) => [r.platform, r.human]);
// [[48, "May 19, 2015"], [49, "May 19, 2015"], [6, "May 19, 2015"], [130, "Jan 28, 2021"], …]
```

| Nier: Automata | Gives | |
|---|---|---|
| `release_dates` | 9 rows | 6 of them for PlayStation 4, one a region |
| `releasesByPlatform(game)` | 3 platforms | each with one date |

For a "Released on" list: `PC: May 19, 2015 · Switch: Jan 28, 2021`. A platform the game was cancelled on, or that only has offline dates, is left out unless `statuses` asks for them.

`region`, `locale`, `statuses` and `fallback` are those of `releaseDate()`.

**Returns** `GameRelease[]`, the same as `releaseDate()`.

## regionalReleases()

```ts
regionalReleases(game, { platform?, statuses? })
```

One release per region, sorted by date.

```ts
const game = await igdb.games
  .select(...releaseDateFields())
  .findByIdOrThrow(7346);
const releases = regionalReleases(game, { platform: Platform.NintendoSwitch });
releases.map((r) => [r.region, r.human]); // [[8, "Mar 03, 2017"], [10, "Oct 25, 2022"]]
```

It is for a game that came out on other dates in other regions, as in "Japan: Jun 24, 2021 ·
Worldwide: Sep 17, 2020". Each is chosen as
`releaseDate()` does within its region, worldwide rows being a region of their own. A region
with only cancelled or offline dates is left out unless `statuses` asks for them.

`platform` and `statuses` are those of `releaseDate()`.

**Returns** `GameRelease[]`, the same as `releaseDate()`.

## formatReleaseDate()

```ts
formatReleaseDate({ precision, start, year?, quarter? }, { locale, dateStyle?, labels? })
```

A release date as text in the visitor's language, from what `releaseDate` or `releases()` gives: "Nov 19, 2026", "Q4 2026" or "TBD" in `en-US`.

```ts
const release = releaseDate(game, { locale: "fr-FR" });
if (release) formatReleaseDate(release, { locale: "fr-FR" }); // "28 janv. 2021"
formatReleaseDate(
  { date: "2026-12-31", precision: "quarter" },
  { locale: "fr-FR" },
); // "T4 2026"
```

IGDB's own `human` is always in English. Days and months come from `Intl`. Quarters and TBD are
written in 13 languages (English, French, German, Spanish, Italian, Portuguese, Dutch, Polish,
Russian, Turkish, Japanese, Chinese and Korean), in English for the others unless `labels` gives
them.

| release | Type | |
|---|---|---|
| `precision` | `"year" \| "day" \| "month" \| "quarter" \| "tbd"` | How much of the date is known: `"day"`, `"month"`, `"quarter"`, `"year"` or `"tbd"`. |
| `start` | `DateInput \| null` | First day of the period; `null` for `tbd`. |
| `year?` | `number \| null` | Read from `start` when missing. |
| `quarter?` | `number \| null` | Read from `start` when missing. |
| `date?` | `DateInput \| null` | Instead of `start`: any day of the period, such as IGDB's `release_dates.date`; `null` or `undefined` for `tbd`. |

| options | Type | |
|---|---|---|
| `locale` | `Locale` | BCP 47 locale: `"fr-FR"`, `"ja"`. |
| `dateStyle?` | `"long" \| "medium" \| "short"` | `"medium"` (default): "Nov 19, 2026", "Nov 2026" in `en-US`. `"long"`: "November 19, 2026", "November 2026". `"short"`: "11/19/26", "11/2026". Quarters, years and TBD are the same in every style. |
| `labels?` | `{ tbd?, quarter? }` | Your own texts, for a language igdb-kit has none for (English is the fallback). |

**Returns** `string`.

A date stored with its precision works too, with its year and quarter read from the date, and so
does a result of `releaseDate()` that went through JSON. Dates are in the Gregorian calendar, as
IGDB's are, whatever the locale's: a Thai page shows 2026, not 2569. An invalid date, or a number
in milliseconds, throws a `QueryError`.

## releaseRegionName()

```ts
releaseRegionName(region: number, locale: Locale)
```

The name of a `ReleaseDateRegion` in the visitor's language: "North America", "Japan", or "world" for a worldwide release.

```ts
releaseRegionName(ReleaseDateRegion.NorthAmerica, "fr-FR"); // "Amérique du Nord"
```

Null for an id added to IGDB after this version.

**Returns** `string | null`.

## eventTime()

```ts
eventTime(event, { locale, timeZone? })
```

When an event starts, in the visitor's language and time zone.

```ts
const event = await igdb.events
  .select("name", "start_time", "end_time", "time_zone")
  .findByIdOrThrow(1121); // Day of the Devs 2026, in Los Angeles
eventTime(event, { locale: "fr-FR", timeZone: "Europe/Paris" }).text; // "6 juin 2026, 00:00 UTC+2"
```

IGDB stores `start_time` and `end_time` in UTC and the event's zone as an abbreviation (`"PST"`, `"JST"`, `"CET"`), which is turned into an IANA zone here: Bun rejects most of them.

| Option | Type | |
|---|---|---|
| `locale` | `Locale` | The visitor's locale: `"fr-FR"`. |
| `timeZone?` | `string` | IANA zone to show the time in, such as the visitor's. Default: the event's own zone. |

**Select its fields** with `...eventTimeFields()`: `start_time`, `time_zone`, `end_time`.

**Returns** `EventTime`:

| Key | Type | |
|---|---|---|
| `start` | `Date \| null` | When the event starts, null when IGDB has no time. |
| `end` | `Date \| null` | When it ends, null when IGDB has no time. |
| `timeZone` | `string \| null` | The event's zone as an IANA name (`"America/Los_Angeles"` for IGDB's `"PST"`), null when unknown. |
| `text` | `string \| null` | The start in the locale's words, in the zone asked for. Null without a start. |

## toDate()

From `igdb-kit`.

```ts
toDate(seconds: number)
```

A `Date` from an IGDB timestamp (Unix seconds), such as `first_release_date`.

```ts
toDate(1431993600).toISOString(); // "2015-05-19T00:00:00.000Z"
```

| The same number | Gives | |
|---|---|---|
| `new Date(1431993600)` | Jan 17, 1970 | JavaScript counts in milliseconds |
| `toDate(1431993600)` | May 19, 2015 | IGDB counts in seconds |

**Returns** `Date`.

## toUnix()

From `igdb-kit`.

```ts
toUnix(date: DateInput)
```

Unix seconds, the unit of IGDB's timestamps, of a `Date`, a `"YYYY-MM-DD"` or ISO string, or a number of seconds: `toUnix(new Date())`, `toUnix("2026-01-01")`.

```ts
toUnix("2026-01-01"); // 1767225600
```

Rounds down.

**Returns** `number`.
