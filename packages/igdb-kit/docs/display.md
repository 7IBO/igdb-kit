# A game page

IGDB answers in rows: a date for each platform and region, a company for each role, an address for each store. The functions of `igdb-kit/game` read these rows and give what a page shows. They send no request.

## From one query to a page

The Witcher 3, for a visitor in France:

```ts
import { imageUrl } from "igdb-kit";
import {
  ageRating,
  ageRatingFields,
  companies,
  companyFields,
  formatReleaseDate,
  localizedName,
  localizedNameFields,
  ratingFields,
  ratingOf,
  releaseDate,
  releaseDateFields,
  storeLinkFields,
  storeLinks,
} from "igdb-kit/game";

const locale = "fr-FR";

const game = await igdb.games
  .select(
    "cover.image_id",
    ...localizedNameFields(),
    ...releaseDateFields(),
    ...companyFields(),
    ...storeLinkFields(),
    ...ratingFields(),
    ...ageRatingFields(),
  )
  .findByIdOrThrow(1942);

const release = releaseDate(game, { locale });
const stores = storeLinks(game, { locale, stores: ["steam", "playstation"] });

const page = {
  title: localizedName(game, locale)?.name,
  cover: imageUrl(game.cover?.image_id, "cover_big"),
  released: release && formatReleaseDate(release, { locale }),
  studios: companies(game).developers.map((studio) => studio.name),
  stores: stores.map((link) => link.url),
  score: ratingOf(game, { minCount: 5 })?.value,
  age: ageRating(game, { locale })?.label,
};
```

```json
{
  "title": "The Witcher 3: Wild Hunt",
  "cover": "https://images.igdb.com/igdb/image/upload/t_cover_big/coaarl.jpg",
  "released": "19 mai 2015",
  "studios": ["CD Projekt RED"],
  "stores": [
    "https://store.steampowered.com/app/292030",
    "https://store.playstation.com/fr-fr/concept/204794"
  ],
  "score": 92.74900068338036,
  "age": "18"
}
```

The query is the same for every visitor. Only `locale` changes:

| | `fr-FR` | `en-US` | `ja-JP` |
|---|---|---|---|
| Title | The Witcher 3: Wild Hunt | The Witcher 3: Wild Hunt | ウィッチャー3 ワイルドハント |
| Date | 19 mai 2015 | May 19, 2015 | 2015/05/19 |
| Age rating | 18, from PEGI | M, from the ESRB | Z, from CERO |

## The fields to select

Each function has its list of fields, to spread into `select()`: `releaseDateFields()` for `releaseDate()`. Without a field it needs, the call does not compile, and the error names the field. `companyFields()` brings the name of each company, or the fields you want to show: `companyFields("name", "logo.image_id")`.

A function takes one game: for a list, `games.map((game) => releaseDate(game, { locale }))`.

## The date

`releaseDate()` takes the full release rather than the early access, in the visitor's region, else worldwide. When the region's date is a later port's, it takes the worldwide one too: The Witcher 2 shows May 2011, when it came out on PC, though its only European date is the Xbox 360's, in April 2012. With `platform`, it reads one platform only.

IGDB does not always know the day. `formatReleaseDate()` writes what is known: “Nov 2026”, “Q4 2026” or “TBD” in English.

## Studios and stores

`companies()` sorts the companies by role: `developers`, `publishers`, `porting` and `supporting`.

`storeLinks()` gives one link for each product, in the visitor's language where the store has it. Each says its `store`, such as `"steam"`. Name the stores you show in `stores`: Amazon alone can have ten links for one game. It sends no request, so it cannot tell that a store removed a page: it leaves out archived copies, and the Xbox 360 Marketplace, closed in 2024.

## The score

`ratingOf()` gives a score out of 100 and its number of votes, or `null` below `minCount`: with a single vote, a game can have 100. It is the average of the press and of IGDB's users. For one of them alone, select `ratingFields("critics", "users")` and pass `prefer: ["critics"]`.

## Images

IGDB gives the id of an image, and `imageUrl()` its address at the size you ask:

```ts
imageUrl("coaarl", "cover_big"); // 264 x 352 pixels, the usual shape of a cover
imageUrl("coaarl", "cover_big", { retina: true }); // 528 x 704, for a sharp screen
imageSrcSet("coaarl", "cover_big"); // both, for the srcset of an <img>
```

A banner and a logo take one request with the game:

```ts
import { imageUrl } from "igdb-kit";
import { bestImage, bestImageFields, bestLogo, logoFields } from "igdb-kit/game";

const { game, logos } = await igdb.batch({
  game: igdb.games.select("name", ...bestImageFields()).findByIdOrThrow(1942),
  logos: igdb.logos.select(...logoFields()).findByGames([1942]),
});

const banner = bestImage(game, { prefer: "background" }); // an artwork, else a screenshot
const logo = bestLogo(logos.get(1942) ?? [], { on: "dark" }); // the white one, else the color one

const urls = {
  banner: imageUrl(banner?.image_id, "1080p"),
  logo: imageUrl(logo?.image_id, "logo_med", { format: "webp" }), // a jpg would paint its background black
};
```

## What IGDB does not know

Most games have no age rating, and few have a number of players. A function then gives `null` or an empty list, and `imageUrl()` gives `undefined`: show each block of the page only when it holds something.

`null` never means “no”: IGDB does not say. `supportsLanguage()` answers for the voices (`audio`), the `subtitles` and the `interface`: `true`, `false` when IGDB lists other languages and not this one, `null` when it lists none.

## More for the page

Every function, by what it is for, is in [Functions](../functions.md). The ones a game page needs most often:

| To show | Use |
|---|---|
| The box art of the visitor's country | `localizedCover()` |
| How long the game takes | `timeToBeat()`, then `formatPlaytime()` |
| How many can play, and how | `multiplayer()` |
| Whether it is a game, a DLC or a remake | `gameKind()` |
| Its original, its DLCs, its remakes | `parentGame()`, `relatedGames()` |
| Its trailers | `videoLinks()` |
| Its site, wikis and social pages | `websiteLinks()`, `wikipediaLink()` |
| The languages it is in | `languages()`, `supportsLanguage()` |
| Its genres in the visitor's language | `label()` |
| Its awards | `award_entries.winner` and `award_entries.award_category.name` in `select()` |
| The versions of a console | `platformVersions()` |
| When an event starts, in the visitor's time zone | `eventTime()` |

## Next

- [Languages](languages.md): the title, the genres and the regions in the visitor's language
- [Linked data](linked-data.md): the covers and the playtimes of a list of games, without a request for each
- [Next.js](nextjs.md) or [another framework](frameworks.md): where this code goes in an app, and how IGDB is asked once a day for each game
