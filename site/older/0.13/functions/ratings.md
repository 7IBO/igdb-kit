# Ratings and age ratings

The score to show with its number of votes, and the age rating of the user's country. Imported from `igdb-kit/game`.

In the guides: [The score](/guides/display#the-score).

## ratingOf()

```ts
ratingOf(game, { prefer?, minCount? })
```

The rating to show for a game: the first source of `prefer` with a value and at least `minCount` votes, else null.

```ts
const game = await igdb.games
  .select("name", ...ratingFields("critics", "users"))
  .findByIdOrThrow(1942);
ratingOf(game, {
  prefer: ["critics", "users"],
  minCount: { critics: 3, users: 20 },
});
// { value, count, source: "critics" }, or the users' rating when fewer than 3 critics rated it
```

| Robotron X | Gives | |
|---|---|---|
| `total_rating` | 100 | from one critic's review |
| `ratingOf(game, { minCount: 20 })` | null | too few reviews to show it |

IGDB's `total_rating` mixes the critics' and users' ratings, so a game with a single vote can
have a total of 100: `minCount` keeps it out. Only the fields of the sources in `prefer` are
required, and they must be numbers: convert a `numeric` column of a local copy, which is read as
a string.

| Option | Type | |
|---|---|---|
| `prefer?` | `("total" \| "critics" \| "users")[]` | The sources to try, in order. Default `["total"]`. |
| `minCount?` | `number \| Partial<Record<"total" \| "critics" \| "users", number>>` | The fewest votes or reviews a rating needs to be shown, for every source or per source: `{ critics: 3, users: 20 }`. Default 1; below 1 counts as 1. Throws a `TypeError` when not a finite number. |

**Select its fields** with `...ratingFields(...sources: ("total" | "critics" | "users")[])`. The fields `ratingOf()` reads for these sources (all three by default), to spread into `select()`.

**Returns** `GameRating | null`:

| Key | Type | |
|---|---|---|
| `value` | `number` | From 0 to 100, as IGDB stores it, not rounded. |
| `count` | `number` | The votes or reviews behind it. |
| `source` | `"total" \| "critics" \| "users"` | Whose rating it is: users, critics, or both together. |

## ageRating()

```ts
ageRating(game, organization: number | number[] | { locale })
```

The age rating a game has from one organization, from the first of several that rated it, or for the visitor's country.

```ts
const game = await igdb.games
  .select("age_ratings.organization", "age_ratings.rating_category")
  .findByIdOrThrow(1942);
ageRating(game, AgeRatingOrganization.PEGI); // { label: "18", minimumAge: 18, ... }
ageRating(game, { locale: "ja-JP" }); // { organization: 3, label: "Z", minimumAge: 18, ... }
```

| The Witcher 3: Wild Hunt | Gives | |
|---|---|---|
| `age_ratings[1].rating_category` | 12 | the id of a label, not an age |
| `ageRating(game, { locale: "fr-FR" })?.label` | 18 | PEGI's label, for a visitor in France |

With `{ locale }`, its own organization comes first, then ESRB and PEGI (USK, PEGI, ESRB in
Germany; CERO, ESRB, PEGI in Japan), which finds a rating for more games. Null when none rated the
game, as for most of IGDB.

**Select its fields** with `...ageRatingFields()`: `age_ratings.organization`, `age_ratings.rating_content_descriptions.description`, `age_ratings.rating_category.rating`, `age_ratings.synopsis`.

**Returns** `GameAgeRating | null`:

| Key | Type | |
|---|---|---|
| `organization` | `number` | `AgeRatingOrganization` id. |
| `category` | `number` | `age_rating_categories` id. |
| `label` | `string \| null` | The rating as printed on the box: `18` (PEGI), `M` (ESRB), `MA 15+` (ACB), `Z` (CERO). `null` for a category added to IGDB after this version, unless `rating_category.rating` is selected. |
| `minimumAge` | `number \| null` | The age the rating starts at: 0 for all ages, 18 for PEGI 18 or CERO Z. `null` for a rating without one: pending (ESRB RP), refused classification (ACB RC), test (GRAC), parental guidance (ACB PG), or a category added to IGDB after this version. |
| `descriptors` | `string[]` | Content descriptors (`Violence`, `In-Game Purchases`), when `rating_content_descriptions.description` is selected. Most ratings have none: an empty list does not mean "no sensitive content". |
| `synopsis` | `string \| null` | IGDB's free text, when selected: rare, and only from PEGI, ACB and GRAC. |
| `row` |  | The `age_ratings` row as selected. |

When an organization rated a game twice, the strictest rating wins. It reads the content
descriptors as text, which `age_ratings.*` leaves as ids: select `ageRatingFields()`, or add
`age_ratings.rating_content_descriptions.description`.

## ageRatings()

```ts
ageRatings(game)
```

Every age rating of a game, one per organization (the strictest when there are two).

```ts
const game = await igdb.games
  .select(...ageRatingFields())
  .findByIdOrThrow(1942);
ageRatings(game).map((r) => r.label); // ["R 18+", "18", "Z", "16", "18", "19+", "M"]
```

**Returns** `GameAgeRating[]`, the same as `ageRating()`.
