# Names

The title and the box art of a game for a locale. Imported from `igdb-kit/game`.

In the guides: [Languages](/guides/languages) and [From one query to a page](/guides/display#from-one-query-to-a-page).

## localizedName()

```ts
localizedName(game, locale: Locale)
```

The name of a game for a locale (`ja-JP`, `zh-TW`, `fr-FR`), with fallbacks.

```ts
const game = await igdb.games
  .select(
    "name",
    "game_localizations.name",
    "game_localizations.region",
    "alternative_names.name",
    "alternative_names.comment",
  )
  .findByIdOrThrow(1942);
localizedName(game, "ja-JP"); // { name: "ウィッチャー3 ワイルドハント", source: "localization", language: "ja-JP", variant: null }
localizedName(game, "pl-PL"); // { name: "Wiedźmin 3: Dziki Gon", source: "alternative_name", language: "pl", variant: null }
```

It takes the first it finds: the localization of the locale's language, an alternative name in
that language (read from IGDB's free-text `comment` by `parseAlternativeName()`), the
European localization for a European country, then `name`. Null only when the game has no name in
the selection.

**Select its fields** with `...localizedNameFields()`: `name`, `alternative_names.name`, `alternative_names.comment`, `game_localizations.name`, `game_localizations.region`.

They cover `localization()` too.

**Returns** `LocalizedName | null`:

| Key | Type | |
|---|---|---|
| `name` | `string` | The name to show. |
| `source` | `"localization" \| "alternative_name" \| "name"` | Where the name comes from: the game's localization for the locale's language (`ja-JP`, `ko-KR`), an alternative name in the locale's language ("Japanese title", "Chinese title - traditional", "UK title" for `en-GB`), the European localization for a European locale, or the game's own name. |
| `language` | `string \| null` | The language of the name as far as IGDB says: `"ja-JP"` or `"ko-KR"` for a localization, the language of an alternative name's comment (`"pl"`, `"zh-Hant"`, `"en-GB"`), which is the `locale` `alternativeTitles()` gives that name. Null for the European localization and the game's own name. |
| `variant` | `"abbreviation" \| "alternative" \| "stylized" \| "spelling" \| "working" \| "original" \| "translated" \| "romanized" \| "unofficial" \| "former" \| null` | The variant an alternative name's comment gives (`"original"`, `"stylized"`), else null. |

Alternative names are checked against the script of their language: a "Japanese title" in Latin
letters is skipped for Japanese, and so are Latin names for Chinese, Korean, Russian, Greek,
Arabic, Hebrew, Thai or Hindi. Only a name marked "original" is trusted as it is, since some
official titles are in Latin letters ("BIOHAZARD").

Romanizations, abbreviations, unofficial, working and former titles are skipped, and so are
translations, unless written in the language's own script ("Korean title - translated" is usually
in hangul, "Japanese title - translated" in English). A "Latin America title" comes before a
"Spanish title" where `resolveLocale()` picks Latin American Spanish (`es-419`, `es-MX`,
`es-US`).

## localizedCover()

```ts
localizedCover(game, locale: Locale)
```

The cover to show for a locale: the localization's cover for the locale's language (the Japanese or Korean box art), then the European one for a European country, then the game's `cover`.

```ts
const game = await igdb.games
  .select(
    "cover.image_id",
    "game_localizations.region",
    "game_localizations.cover.image_id",
  )
  .findByIdOrThrow(1942);
imageUrl(localizedCover(game, "ja-JP")?.image_id, "cover_big");
```

Null when there is none. A regional cover belongs to its localization, not to the game, so a query of `covers` by game misses it.

**Select its fields** with `...localizedCoverFields()`: `cover.image_id`, `game_localizations.region`, `game_localizations.cover.image_id`.

**Returns** `LocalizedCover | null`:

| Key | Type | |
|---|---|---|
| `image_id` | `string` | The cover's `image_id`, for `imageUrl()`. |
| `source` | `"localization" \| "cover"` | The localization's own cover (Japanese, Korean or European box art), or the game's `cover`. |
| `region` | `number \| null` | `Region` id of the localization, null for the game's cover. |

## localization()

```ts
localization(game, locale: Locale)
```

The localization of a game for a locale (`ja-JP`, `ko`, `en-GB`): the one of its language (Japan, Korea), else Europe for a European country.

```ts
const game = await igdb.games
  .select(...localizedNameFields())
  .findByIdOrThrow(1025);
localization(game, "ja-JP")?.name; // "The Legend of Zelda 2: リンクの冒険"
```

Null when there is none, as for most games, and it can have no `name` but only a regional `cover`.
For a title, use `localizedName()`, which falls back to the other names, and for box art
`localizedCover()`.

## alternativeTitles()

```ts
alternativeTitles(game)
```

The alternative names of a game, each with what its comment says: its kind, its language, its variant.

```ts
const game = await igdb.games
  .select(...alternativeNameFields())
  .findByIdOrThrow(1020);
const short = alternativeTitles(game).filter((t) => t.kind === "abbreviation");
short.map((t) => t.name); // ["GTA 5", "GTA V", "GTAV", "GTA5"]
```

They come in IGDB's order, without the names of executable files that IGDB keeps among them. For
the title to show a visitor, `localizedName()` picks among them, without abbreviations,
unofficial, working and former titles.

**Select its fields** with `...alternativeNameFields()`: `alternative_names.name`, `alternative_names.comment`.

**Returns** `AlternativeTitle[]`:

| Key | Type | |
|---|---|---|
| `name` | `string` | The name as IGDB writes it. |
| `comment` | `string \| null` | IGDB's free-text comment, null when there is none. |
| `locale` | `string \| null` | Tag of the language the name is written in (`"zh-Hans"`, `"es-419"`), the `language` `localizedName()` gives when it picks the name: compare it with the `language` of `resolveLocale()`. Null when the comment names no language, and when the name is not in its script: a romanization, a "Russian title" in Latin letters, kana in a "Chinese title". Null too for a translation out of a language written in Latin letters ("Portuguese title - translated" is in English). A name marked "original" keeps it, as some official titles are in Latin letters ("BIOHAZARD"). |
| `inScript` | `boolean \| null` | Whether the name has a letter of its language's script, for the languages not written in Latin letters: Japanese (kana or han), Chinese (han without kana), Korean, Russian, Ukrainian, Bulgarian, Belarusian, Macedonian, Greek, Hebrew, Arabic, Persian, Thai and Hindi. True for the others, which are not checked, and null when the comment names none. |
| `row` |  | The `alternative_names` row as selected. |
| `kind` | `"language" \| "regional" \| "platform" \| "alternative" \| "stylized" \| "spelling" \| "abbreviation" \| "working" \| "executable" \| "other"` | What the name is: a title in a language, an abbreviation, a working title… |
| `language` | `string \| null` | Tag of the language or market the comment names: `"ja"`, `"zh-Hans"`, `"pt-BR"`, `"en-GB"` for "UK title". Null when it names none, as for a European or international title. A `"translated"` or `"romanized"` name is usually not written in it: the `locale` of `alternativeTitles()` says whether it is. |
| `variant` | `"original" \| "translated" \| "romanized" \| "stylized" \| "spelling" \| "abbreviation" \| "alternative" \| "unofficial" \| "working" \| "former" \| null` | Which form of the title it is, null when the comment does not say. |

`locale` is the language a name is written in, for an app that stores the titles of every
language: a "Russian title" in Latin letters has the `language` `"ru"` and the `locale` null.

## parseAlternativeName()

```ts
parseAlternativeName(comment: string | null)
```

Reads the free-text `comment` of an `alternative_names` row: over 700 different ones in IGDB, from "Japanese title - romanization" and "Chinese title - simplified" to "Brazilian title", "Korean title - translated", "UK title" or "Windows Executable", with their typos and capitalizations.

```ts
parseAlternativeName("Japanese title - romanization"); // { kind: "language", language: "ja", variant: "romanized" }
parseAlternativeName("Chinese title - traditional"); // { kind: "language", language: "zh-Hant", variant: null }
parseAlternativeName("Steam title"); // { kind: "platform", language: null, variant: null }
```

**Returns** `AlternativeNameInfo`:

| Key | Type | |
|---|---|---|
| `kind` | `"language" \| "regional" \| "platform" \| "alternative" \| "stylized" \| "spelling" \| "abbreviation" \| "working" \| "executable" \| "other"` | What the name is: a title in a language, an abbreviation, a working title… |
| `language` | `string \| null` | Tag of the language or market the comment names: `"ja"`, `"zh-Hans"`, `"pt-BR"`, `"en-GB"` for "UK title". Null when it names none, as for a European or international title. A `"translated"` or `"romanized"` name is usually not written in it: the `locale` of `alternativeTitles()` says whether it is. |
| `variant` | `"original" \| "translated" \| "romanized" \| "stylized" \| "spelling" \| "abbreviation" \| "alternative" \| "unofficial" \| "working" \| "former" \| null` | Which form of the title it is, null when the comment does not say. |
