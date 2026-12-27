# Languages and labels

What a locale picks in IGDB, the languages of a game, and IGDB's labels in the user's language. Imported from `igdb-kit/game`, but `createLabels()` and `en` from `igdb-kit/i18n`.

In the guides: [Languages](/guides/languages).

## languages()

```ts
languages(game, { locale? })
```

The languages of a game, each with its audio, subtitles and interface support, the visitor's first when `locale` is given.

```ts
const game = await igdb.games
  .select(
    "language_supports.language.native_name",
    "language_supports.language.locale",
    "language_supports.language_support_type",
  )
  .findByIdOrThrow(1942);
languages(game)
  .filter((l) => l.audio)
  .map((l) => l.language.native_name); // ["Polski", "Deutsch", "English (US)", ...]
```

| The Witcher 3: Wild Hunt | Gives | |
|---|---|---|
| `language_supports` | 48 rows | up to three a language: audio, subtitles, interface |
| `languages(game)` | 19 languages | 10 of them with audio |

IGDB lists only what is supported. A kind of support that no row of the game mentions, as often
for audio and subtitles, is `null` rather than false. The list is empty when IGDB has no language
data, which is common too.

| Option | Type | |
|---|---|---|
| `locale?` | `Locale` | The visitor's locale: its languages come first (`fr-CA`: French; `en-GB`: English (UK), then English). |

**Select its fields** with `...languageFields(field?, ...more?)`. The fields `languages()` and `supportsLanguage()` read, to spread into `select()`: the languages as ids, or with the fields you name (`languageFields("native_name")`).

**Returns** `GameLanguage[]`:

| Key | Type | |
|---|---|---|
| `language` |  | The `language` as selected: an id, or an object with `name`, `native_name`, `locale`... |
| `audio` | `boolean \| null` | Voice-over in this language. `null` (unknown) when IGDB has no audio data at all for the game; false when it lists audio for other languages only. |
| `subtitles` | `boolean \| null` | Same rule as `audio`. |
| `interface` | `boolean \| null` | Same rule as `audio`. |

## supportsLanguage()

```ts
supportsLanguage(game, locale: Locale)
```

Whether a game has audio, subtitles and interface in the visitor's language (any of the locale's IGDB languages: Spanish (Spain) counts for `es-MX`).

```ts
supportsLanguage(game, "fr-FR"); // { language: 12, audio: true, subtitles: true, interface: true }
```

Each is `true`, `false`, or `null` when IGDB has no data of that kind for the game; all three are `null` when it has no language data at all.

**Returns** `LanguageSupport`:

| Key | Type | |
|---|---|---|
| `language` | `number \| null` | The `Language` id the answer is for: the first of the locale's languages the game lists (`en-GB`: English (UK), else English). Null when it lists none of them. |
| `audio` | `boolean \| null` | Voice-over in the language. `null` (unknown) when IGDB has no audio data at all for the game, which is common. |
| `subtitles` | `boolean \| null` | Same rule as `audio`. |
| `interface` | `boolean \| null` | Same rule as `audio`. |

## languageName()

```ts
languageName(language: number | Locale, locale: Locale, { native? })
```

The name of a language in the visitor's language: "French", "British English", "Simplified Chinese" in `en-US`.

```ts
languageName("zh-TW", "fr-FR"); // "chinois traditionnel"
languageName(Language.Japanese, "en-US", { native: true }); // "日本語"
```

Takes a `Language` id, IGDB's `languages.locale` (`"zh-TW"`, `"es-MX"`) or any BCP 47 tag. Names are as `Intl` writes them, in lowercase in some languages. Null when unknown.

| Option | Type | |
|---|---|---|
| `native?` | `boolean` | The language's name in itself ("Deutsch", "日本語") rather than in `locale`. |

**Returns** `string | null`.

## countryName()

```ts
countryName(country: number | string, locale: Locale)
```

The name of a country from an ISO 3166-1 code, numeric as IGDB stores them (`companies.country`, `external_games.countries`: 250) or alpha-2 (`"FR"`).

```ts
countryName(250, "fr-FR"); // "France"
countryName("DE", "en-US"); // "Germany"
```

Null when unknown.

**Returns** `string | null`.

## resolveLocale()

```ts
resolveLocale(locale: Locale)
```

What IGDB data a locale (`"fr-FR"`, `"ja"`, `"zh-Hant"`, `"pt_BR"`) picks: release region, game localizations, age rating organizations and IGDB languages.

```ts
resolveLocale("fr-CA");
// { locale: "fr-CA", language: "fr", script: "Latn", country: "CA", releaseRegion: 2,
//   localizationRegions: [], ageRatingOrganizations: [1, 2], languages: [12] }
```

A locale without a country gets its likely one (`"fr"` is France, `"en"` the US, `"zh"` China). The other helpers of `igdb-kit/game` call it for their `locale` option.

**Returns** `ResolvedLocale`:

| Key | Type | |
|---|---|---|
| `locale` | `string` | The locale in canonical form: `"pt-BR"` for `"pt_br"`. |
| `language` | `string` | Lowercase language code: `"fr"`. |
| `script` | `string \| null` | Script, given or likely: `"Latn"`, `"Hant"` for `zh-TW`, `"Jpan"` for `ja`. Null when unknown. |
| `country` | `string \| null` | Country, given or likely: `"FR"` for `"fr"`, `"US"` for `"en"`, `"CN"` for `"zh"`. A UN M.49 region code when the locale has one (`"419"` for `es-419`). Null when unknown. |
| `releaseRegion` | `number \| null` | `ReleaseDateRegion` id of the country: Europe for a European country, North America for the US and Canada, Japan, Korea, China, Asia (Taiwan, Hong Kong, Southeast Asia), Australia, New Zealand and Brazil. Null for a country IGDB has no region for. |
| `localizationRegions` | `number[]` | `Region` ids of the game localizations for this locale, best first: the one of its language (Japan for `ja`, Korea for `ko`), then Europe for a European country. |
| `ageRatingOrganizations` | `number[]` | `AgeRatingOrganization` ids, best first: the country's own (USK in Germany, PEGI in the rest of Europe, ESRB in the Americas, CERO, GRAC, CLASS_IND, ACB), then ESRB and PEGI. |
| `languages` | `number[]` | `Language` ids of the locale's language, best first: `[EnglishUK, English]` for `en-GB`, `[SpanishMexico, SpanishSpain]` for `es-419`. Empty when IGDB does not list the language. |

## createLabels()

From `igdb-kit/i18n`.

```ts
createLabels(dictionaries?)
```

Labels of IGDB's fixed values in the visitor's language: genres, themes, game modes, player perspectives, game types and statuses, release statuses and regions, website types, popularity types, company sizes, image types, the age rating descriptors...

```ts
import { createLabels } from "igdb-kit/i18n";
import { fr } from "igdb-kit/i18n/fr";
import { ja } from "igdb-kit/i18n/ja";

const { label, entries } = createLabels([fr, ja]);
label("genres", Genre.RolePlayingRPG, "fr-FR"); // "Jeu de rôle (RPG)"
game.genres.map((genre) => label("genres", genre, locale)); // ids or rows
entries("themes", "ja"); // [{ id: 1, label: "アクション" }, ...]
```

IGDB has them in English only.

**Returns** `Labels`.

English is built in. Each other language is an entry point, so an app ships only the languages
it imports: `igdb-kit/i18n/fr`, `de`, `es`, `pt-BR`, `pl`, `ru`, `ja` and `zh-CN`. A locale uses
the dictionaries of its language and script (`fr-CA` uses `fr`, `pt-PT` uses `pt-BR`, `zh-TW`
none of `zh-CN`), the one of its country first, then English.

## label()

```ts
label(endpoint, row, locale: Locale)
```

The label of a row in the visitor's language, from its id or from the row itself.

```ts
const labels = createLabels([fr]);
labels.label("genres", Genre.RolePlayingRPG, "fr-FR"); // "Jeu de rôle (RPG)"
```

English when no dictionary has it, and the row's own label for an id added to IGDB after this
version. Null for an unknown id without a row; a known id, such as `Genre.RolePlayingRPG`,
always has a label, so its result is a `string`.

`endpoint` is one of `"age_rating_content_description_types"`, `"age_rating_content_descriptions_v2"`, `"artwork_types"`, `"character_genders"`, `"character_species"`, `"collection_membership_types"`, `"collection_relation_types"`, `"collection_types"`, `"company_sizes"`, `"company_statuses"`, `"company_types"`, `"game_modes"`, `"game_release_formats"`, `"game_statuses"`, `"game_types"`, `"genres"`, `"image_types"`, `"language_support_types"`, `"network_types"`, `"platform_types"`, `"player_perspectives"`, `"popularity_types"`, `"regions"`, `"release_date_regions"`, `"release_date_statuses"`, `"themes"`, `"website_types"`.

**Returns** `string | null`.

## description()

```ts
description(endpoint, row, locale: Locale)
```

The description of a release status or collection type, as `label()` does labels.

```ts
const labels = createLabels([fr]);
labels.description(
  "release_date_statuses",
  ReleaseDateStatus.Cancelled,
  "fr-FR",
);
// "Statut indiquant quand le jeu a été annulé sur une plateforme et dans une région données."
```

`endpoint` is one of `"release_date_statuses"`, `"collection_types"`, `"collection_membership_types"`, `"collection_relation_types"`.

**Returns** `string | null`.

## entries()

```ts
entries(endpoint, locale: Locale)
```

Every id of an endpoint with its label, in IGDB's id order: the options of a filter.

```ts
const labels = createLabels([fr]);
labels.entries("game_modes", "fr-FR");
// [{ id: 1, label: "Solo" }, { id: 2, label: "Multijoueur" }, …]
```

To add an option of your own, such as "All", type the list as `LabelEntry[]`.

`endpoint` takes the same values as in `label()`.

**Returns** `LabelEntry[]`:

| Key | Type | |
|---|---|---|
| `id` | `Id` | The row's id in IGDB. |
| `label` | `string` | Its label in the visitor's language. |

## en

From `igdb-kit/i18n`.

English labels of IGDB's fixed values, with IGDB's typos and lowercase names fixed.
