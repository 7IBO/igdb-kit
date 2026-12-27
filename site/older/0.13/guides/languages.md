# Languages

IGDB writes in English. The other languages are spread over several endpoints: titles by region, covers by region, names with a comment that says their language. Give a function the visitor's locale, `"fr-FR"` or just `"fr"`, and it picks the right row.

| To show | Use |
|---|---|
| A game's title | `localizedName(game, locale)` |
| The box art of the visitor's region | `localizedCover(game, locale)` |
| Its genres, themes and other labels | `label("genres", id, locale)`, [below](#genres-themes-and-other-labels) |
| The release date of the visitor's region | `releaseDate(game, { locale })`, then `formatReleaseDate(release, { locale })` |
| The age rating of the visitor's country | `ageRating(game, { locale })` |
| Store pages in the visitor's language | `storeLinks(game, { locale })` |
| The Wikipedia article, else the English one | `wikipediaLink(game, { locale })` |
| Whether the game is in the visitor's language | `supportsLanguage(game, locale)`, `languages(game, { locale })` |
| The name of a region, a country, a language | `releaseRegionName()`, `countryName()`, `languageName()` |
| When an event starts, in the visitor's time zone | `eventTime(event, { locale, timeZone })` |

| To find games | Use |
|---|---|
| By a title in another language | `igdb.searchAll("ウィッチャー")` |
| By a genre typed in the visitor's language | `createIGDB({ …, labels: [fr] })`, then `g.genres.named("Jeu de rôle")` |
| With a French voice-over | `g.supportsLanguage("fr-FR", "audio")` |

The locale is the browser's `navigator.language`, or the first language of the `Accept-Language` header on a server.

## What a locale picks

`resolveLocale("de-DE")` gives the choices the functions above make:

| | For `de-DE` | Read by |
|---|---|---|
| `releaseRegion` | 1, Europe | `releaseDate()` |
| `localizationRegions` | 4, Europe | `localizedName()`, `localizedCover()` |
| `ageRatingOrganizations` | 4, 2, 1: USK, then PEGI and ESRB | `ageRating()` |
| `languages` | 27, German | `supportsLanguage()` |

A locale without a country takes its likely one: `"fr"` is France, `"en"` the United States, `"zh"` China. Call `resolveLocale()` yourself only for a query of your own.

## Genres, themes and other labels

`igdb-kit/i18n` has the labels of 27 endpoints, such as `genres`, `themes`, `game_modes` and `release_date_statuses`, in nine languages. English is built in, and an app ships only the other ones it imports:

```ts
import { Genre } from "igdb-kit";
import { createLabels } from "igdb-kit/i18n";
import { fr } from "igdb-kit/i18n/fr";
import { ja } from "igdb-kit/i18n/ja";

const { label, entries } = createLabels([fr, ja]);

label("genres", Genre.RolePlayingRPG, "fr-FR"); // "Jeu de rôle (RPG)"
game.genres?.map((genre) => label("genres", genre, locale)); // ids or rows
entries("themes", "fr"); // [{ id: 1, label: "Action" }, …], the options of a filter
```

The others are `de`, `es`, `pt-BR`, `pl`, `ru` and `zh-CN`. A label that is missing in one language is given in English. For a language of your own, or to change a word, pass an object of the type `LabelDictionary`.

## Every title of a game

To store the titles of all the languages, for a search of your own, `alternativeTitles(game)` gives each name with its language and the kind of name it is. IGDB marks some romanizations as a “Japanese title”: `inScript` says whether a title is written in the letters of its language, and `localizedName()` skips those that are not.

## Next

- [Finding games](/guides/finding-games): a search that reads every title
- [A game page](/guides/display): the title, date, stores and age rating for a locale, in one query
- [Queries](/guides/queries): filters by name, by language and by date
