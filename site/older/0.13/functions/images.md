# Images and logos

The picture to show, and its address at the size the page needs. Imported from `igdb-kit`, but `bestImage()` and `bestLogo()` from `igdb-kit/game`.

In the guides: [Images](/guides/display#images).

## imageUrl()

```ts
imageUrl(imageId: string, size?, { retina?, format? })
```

URL of an IGDB image from its `image_id` (covers, screenshots, artworks, logos...), or from the `url` field IGDB returns (always `t_thumb`, without protocol).

```ts
imageUrl("coaarl", "cover_big");
// "https://images.igdb.com/igdb/image/upload/t_cover_big/coaarl.jpg"
imageUrl("coaarl", "cover_big", { retina: true, format: "webp" });
// "https://…/t_cover_big_2x/coaarl.webp"
```

| The Witcher 3: Wild Hunt | Gives | |
|---|---|---|
| `cover.url` | 90 px wide | cropped to a square |
| `imageUrl(cover.image_id, "cover_big")` | 264 px wide | the whole cover |

Returns undefined when the input is missing, since IGDB omits empty fields: `imageUrl(game.cover?.image_id, "cover_big", { retina: true })`.

The sizes, in pixels, `thumb` by default:

| Option | Type | |
|---|---|---|
| `retina?` | `boolean` | Twice the pixels, for high-density screens. |
| `format?` | `"jpg" \| "png" \| "webp"` | Default `jpg`, which paints the transparent parts of a logo or an icon black: ask for `webp` or `png` there. |

**Returns** `string`.

- the whole image, inside `cover_small` 90x128, `cover_big` 264x374, `logo_med` 284x160,
  `720p` 1280x720 or `1080p` 1920x1080: a usual cover is 264x352 in `cover_big`;
- cut to fill `micro` 40x40, `thumb` 90x90, `screenshot_med` 555x312, `screenshot_big` 940x529
  or `screenshot_huge` 1280x720.

## imageSrcSet()

```ts
imageSrcSet(imageId: string, size, { format? })
```

A `srcset` for an IGDB image, its size at 1x and 2x for high-density screens: `<img src={imageUrl(id, "cover_big")} srcSet={imageSrcSet(id, "cover_big")}>`.

```ts
imageSrcSet("coaarl", "cover_big");
// "https://…/t_cover_big/coaarl.jpg 1x, https://…/t_cover_big_2x/coaarl.jpg 2x"
```

Undefined when the id is missing.

`size` takes the same values as in `imageUrl()`.

| Option | Type | |
|---|---|---|
| `format?` | `"jpg" \| "png" \| "webp"` | Default `jpg`, which paints the transparent parts of a logo or an icon black: ask for `webp` or `png` there. |

**Returns** `string`.

## bestImage()

From `igdb-kit/game`.

```ts
bestImage(game, { prefer?, covers? })
```

The image to show for a game, with its size: the cover, else an artwork, else a screenshot, since some games have no cover.

```ts
const game = await igdb.games
  .select(...bestImageFields())
  .findByIdOrThrow(119133);
const hero = bestImage(game, { prefer: "background" });
imageUrl(hero?.image_id, "1080p"); // Elden Ring's key art, not one of its logos
```

| The Last of Us | Gives | |
|---|---|---|
| `artworks[0]` | concept art | a sketch, first in the list |
| `bestImage(game, { prefer: "background" })` | its key art | 1100 × 680, with no logo on it |

With `prefer: "background"`, a wide image for a banner. Null when the game has no image at all.

| Option | Type | |
|---|---|---|
| `prefer?` | `"cover" \| "background"` | `"cover"` (default): the box art, else an artwork that is a cover, then key art or another artwork, then a screenshot. `"background"`: a landscape artwork (key art without logo first), then a screenshot, then the cover. Logos, icons and infographics are never picked. |
| `covers?` | `{ image_type, image_id, width, height }[]` | The game's other covers, read from `covers` by game (see `coverFields()`): `game.cover` is only the main one, and IGDB moves alternative, square and historical covers out of `artworks` at the end of 2026. Without a main cover, these come before the artworks. |

**Select its fields** with `...bestImageFields()`. The fields `bestImage()` reads, to spread into `select()`: the cover, the artworks with their type and the screenshots, each with its size.

**Select its fields** with `...coverFields()`: `image_id`, `image_type`, `width`, `height`.

**Returns** `BestImage | null`:

| Key | Type | |
|---|---|---|
| `image_id` | `string` | For `imageUrl()` and `imageSrcSet()`. |
| `source` | `"cover" \| "artwork" \| "screenshot"` | `"cover"` for `game.cover` and the rows of the `covers` option. |
| `type` | `number \| null` | `ImageType` id of an artwork or a row of the `covers` option, from `artworkType()`; null for a screenshot, `game.cover` and a cover IGDB has not typed. |
| `width` | `number \| null` | Of the original image, when selected. |
| `height` | `number \| null` | Of the original image, when selected. |
| `ratio` | `number \| null` | `width / height`: 0.75 for most covers, 1.78 for screenshots; null when unknown. |

## bestLogo()

From `igdb-kit/game`.

```ts
bestLogo(rows, { on?, includeHistorical? })
```

The logo to show for a game, from its rows of `logos` (see `logoFields()`).

```ts
const logos = await igdb.logos.select(...logoFields()).findByGames([1942]);
const logo = bestLogo(logos.get(1942) ?? [], { on: "dark" });
imageUrl(logo?.image_id, "logo_med", { format: "png" });
```

Artworks work too, so data read before IGDB moved logos out of `artworks` still gives one. Null when none fits: with `on`, a white logo is never drawn on a light background, nor a black one on a dark background.

| Option | Type | |
|---|---|---|
| `on?` | `"dark" \| "light"` | What the logo is drawn on. `"dark"`: the white logo, else the color one. `"light"`: the black logo, else the color one. Default: the color logo, then white, then black. |
| `includeHistorical?` | `boolean` | Also pick a historical logo when the game has no current one. IGDB does not say a historical logo's colors, so the default is `true` without `on` and `false` with it. |

**Select its fields** with `...logoFields()`: `image_id`, `image_type`, `width`, `height`.

**Returns** `BestLogo | null`:

| Key | Type | |
|---|---|---|
| `image_id` | `string` | For `imageUrl()`: `imageUrl(logo.image_id, "logo_med", { format: "png" })` keeps transparency. |
| `type` | `number` | `ImageType` id: `GameLogoColor`, `GameLogoWhite`, `GameLogoBlack` or `HistoricalLogo`. |
| `width` | `number \| null` | Of the original image, when selected. |
| `height` | `number \| null` | Of the original image, when selected. |
| `ratio` | `number \| null` | `width / height`, null when unknown. |

## artworkType()

```ts
artworkType(artwork)
```

The type of an artwork as an `ImageType` id: its `image_type`, else its `artwork_type` converted.

```ts
const game = await igdb.games
  .select("artworks.artwork_type", "artworks.image_type")
  .findByIdOrThrow(1942);
const keyArt = game.artworks?.filter(
  (a) => artworkType(a) === ImageType.KeyArtWithoutLogo,
);
```

IGDB replaced `artwork_type` with `image_type` but fills `image_type` on about half of the
artworks and `artwork_type` on nearly all, and the two endpoints number some types differently: 8
is "Infographic" in one and "Main cover" in the other. Null when the artwork has neither, or an
`artwork_type` added to IGDB after this version.

**Returns** `number | null`.

IGDB announced in August 2026 that covers and logos leave `artworks` for `covers` and `logos`,
that the cover and logo types of `artwork_type` stop at the end of 2026, and that the field goes
later. This version asks for it, so upgrade igdb-kit once IGDB has removed it.
