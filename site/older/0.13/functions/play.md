# Playtime and players

How long a game takes, with how many players, and the versions of a console. Imported from `igdb-kit/game`.

In the guides: [More for the page](/guides/display#more-for-the-page).

## timeToBeat()

```ts
timeToBeat(row, { prefer? })
```

The playtime to show from a `game_time_to_beats` row: the first kind of `prefer` that IGDB has (default `normally`, then `hastily`, then `completely`).

```ts
const row = await igdb.game_time_to_beats
  .select("hastily", "normally", "completely", "count")
  .where((t) => t.game_id.eq(1942))
  .first();
const time = timeToBeat(row); // { seconds, kind: "normally", count }
formatPlaytime(time?.seconds); // about "72 hr"
```

Null without a row, as for most games, or without any time in it. The three averages come from different submissions, so `hastily` can exceed `normally`.

| Option | Type | |
|---|---|---|
| `prefer?` | `("hastily" \| "normally" \| "completely")[]` | Kinds to try, in order. Default `["normally", "hastily", "completely"]`. |

**Select its fields** with `...timeToBeatFields()`: `hastily`, `normally`, `completely`, `count`.

**Returns** `Playtime | null`:

| Key | Type | |
|---|---|---|
| `seconds` | `number` | Average time in seconds. |
| `kind` | `"hastily" \| "normally" \| "completely"` | Which of the three averages it is: main story, with extras, 100%. |
| `count` | `number \| null` | Number of submissions behind the averages, often one; `null` when not selected. |

## playtimes()

```ts
playtimes(row)
```

The three averages of a `game_time_to_beats` row, for a page that shows them side by side: the main story, with extras, 100%.

```ts
const row = await igdb.game_time_to_beats
  .select("hastily", "normally", "completely", "count")
  .where((t) => t.game_id.eq(1942))
  .first();
playtimes(row); // { hastily, normally, completely, count }
```

A time IGDB does not have is `null`, and so is the answer without a row or without any time in it.
The averages come from different submissions, so they are not in order (`hastily` can exceed
`normally`), and most rest on one submission: compare `count` to leave thin averages out.

**Returns** `Playtimes | null`:

| Key | Type | |
|---|---|---|
| `hastily` | `number \| null` | Main story, in seconds; `null` when IGDB has no time. |
| `normally` | `number \| null` | Story and some extras, in seconds; `null` when IGDB has no time. |
| `completely` | `number \| null` | 100%, in seconds; `null` when IGDB has no time. |
| `count` | `number \| null` | Number of submissions behind the averages, often one; `null` when IGDB has none. |

## formatPlaytime()

```ts
formatPlaytime(seconds: number | null, { locale?, unitDisplay? })
```

A playtime in seconds as a localized duration: minutes under an hour ("45 min"), hours with half-hour steps under ten hours ("2.5 hr"), whole hours above ("71 hr").

```ts
formatPlaytime(255_600, { locale: "en-US" }); // "71 hr"
formatPlaytime(9_000, { locale: "fr-FR" }); // "2,5 h"
```

Null for a missing, zero, negative or NaN value, so give a fallback where a string is needed: `formatPlaytime(time.seconds) ?? "—"`.

| Option | Type | |
|---|---|---|
| `locale?` | `Locale \| Locale[]` | BCP 47 locale for `Intl.NumberFormat`. Default: the runtime's. |
| `unitDisplay?` | `"short" \| "narrow" \| "long"` | `short` (default): "71 hr"; `narrow`: "71h"; `long`: "71 hours". |

**Returns** `string | null`.

## multiplayer()

```ts
multiplayer(game, platform?: number)
```

Multiplayer support per platform from `multiplayer_modes`, which few games have: an empty list means unknown, not single-player.

```ts
const game = await igdb.games
  .select("multiplayer_modes.*")
  .findByIdOrThrow(1121); // Watch Dogs
multiplayer(game, Platform.XboxOne); // { onlineMax: 8, onlineCoop: true, onlineCoopMax: null, ... }
```

With a platform, its row, else the row that applies to every platform, else null.

**Select its fields** with `...multiplayerFields()`: `multiplayer_modes.platform`, `multiplayer_modes.onlinemax`, `multiplayer_modes.onlinecoop`, `multiplayer_modes.onlinecoopmax`, `multiplayer_modes.offlinemax`, `multiplayer_modes.offlinecoop`, `multiplayer_modes.offlinecoopmax`, `multiplayer_modes.lancoop`, `multiplayer_modes.splitscreen`, `multiplayer_modes.dropin`, `multiplayer_modes.campaigncoop`.

**Returns** `Multiplayer | null`:

| Key | Type | |
|---|---|---|
| `platform` | `number \| null` | `Platform` id; `null` for a row that applies to every platform. |
| `onlineMax` | `number \| null` | Most players in online multiplayer. |
| `onlineCoop` | `boolean \| null` | Online co-op. |
| `onlineCoopMax` | `number \| null` | Most players in online co-op. |
| `offlineMax` | `number \| null` | Most players in offline (local) multiplayer. |
| `offlineCoop` | `boolean \| null` | Offline (local) co-op. |
| `offlineCoopMax` | `number \| null` | Most players in offline (local) co-op. |
| `lanCoop` | `boolean \| null` | Co-op over a local network. |
| `splitscreen` | `boolean \| null` | Offline split screen. |
| `dropIn` | `boolean \| null` | Players can join and leave a running game. |
| `campaignCoop` | `boolean \| null` | The campaign can be played in co-op. |

## platformVersions()

```ts
platformVersions(platform, { region?, locale? })
```

The versions of a platform (PlayStation 4, Slim, Pro; Switch, Lite, OLED) with their release dates, earliest first, undated last.

```ts
const nintendoSwitch = await igdb.platforms
  .select(
    "name",
    "versions.name",
    "versions.platform_version_release_dates.date",
    "versions.platform_version_release_dates.date_format",
    "versions.platform_version_release_dates.release_region",
  )
  .findByIdOrThrow(Platform.NintendoSwitch);
platformVersions(nintendoSwitch, { locale: "fr-FR" }).map((v) => [
  v.version.name,
  v.release?.year,
]);
// [["Initial version", 2017], ["Switch Lite", 2019], ["OLED Model", 2021]]
```

`locale` or `region` picks the date to show, as `releaseDate()` does for a game. Some three quarters of IGDB's versions have a date.

| Option | Type | |
|---|---|---|
| `region?` | `number` | `ReleaseDateRegion` id. Rows of that region come first, then worldwide ones, unless the region's date is a later port's. |
| `locale?` | `Locale` | The visitor's locale, such as `"fr-FR"`, when `region` is not given: its country picks the region, as `resolveLocale()` does. A locale without a country takes its likely one (`"fr"`: France), and a country outside IGDB's regions asks for none. |

**Select its fields** with `...platformVersionFields(...fields)`. The fields `platformVersions()` reads, to spread into `igdb.platforms.select()`, IGDB's English label (`human`) included, with the fields you name on each version (`platformVersionFields("name")`).

**Returns** `PlatformVersionReleases[]`:

| Key | Type | |
|---|---|---|
| `version` |  | The `platform_versions` row as selected. |
| `release` | `GameRelease \| null` | The release date for the visitor's region, chosen as `releaseDate()` does; null without one. |
| `releases` | `GameRelease[]` | One release per region, earliest first: the Switch came out in China in 2019, in Brazil in 2020. |
