# Stores and links

The store pages, sites, videos and store ids of a game. Imported from `igdb-kit/game`.

In the guides: [Studios and stores](/guides/display#studios-and-stores) and [Ids from a store](/guides/finding-games#ids-from-a-store).

## storeLinks()

```ts
storeLinks(game, { stores?, locale? })
```

The store pages of a game, one per product, from its `websites` and `external_games`.

```ts
const game = await igdb.games
  .select("websites.url", "websites.trusted")
  .findByIdOrThrow(1942);
storeLinks(game).map((l) => l.store); // ["epic", "steam", "gog", "xbox", "playstation", "nintendo"]
```

| The Witcher 3: Wild Hunt | Gives | |
|---|---|---|
| `websites` | 16 links | wikis and social networks among them |
| `storeLinks(game)` | 6 links | all to stores |

The store is read in the link's address, not in its declared type: IGDB has Steam links that lead
to web.archive.org, and Xbox links typed as Epic. Select `storeLinkFields()`: with `websites`
alone, the pages only `external_games` holds are missed.

| Option | Type | |
|---|---|---|
| `stores?` | `Store[]` | Only these stores. |
| `locale?` | `Locale` | The visitor's locale: store pages in its language where the address says it (see `localizeStoreUrl()`), and Amazon products of its country only, when IGDB says where they are sold. |

**Select its fields** with `...storeLinkFields()`: `websites.url`, `external_games.external_game_source`, `external_games.uid`, `external_games.url`, `websites.trusted`, `external_games.platform`, `external_games.countries`, `external_games.game_release_format`.

**Returns** `StoreLink[]`:

| Key | Type | |
|---|---|---|
| `store` | `Store` | The store, read from the address. One of `"steam"`, `"epic"`, `"gog"`, `"playstation"`, `"xbox"`, `"nintendo"`, `"apple"`, `"google_play"`, `"amazon"`, `"amazon_luna"`, `"meta"`, `"itch"`, `"gamejolt"`, `"utomik"`, `"kartridge"`, `"focus_entertainment"`. |
| `url` | `string` | The address of the game's page. |
| `trusted` | `boolean \| null` | `websites.trusted`; `null` for a link that only comes from `external_games`. |
| `source` | `"website" \| "external_game"` | The IGDB endpoint the link comes from. |
| `built` | `boolean` | True when IGDB has no URL and it was built from the store id (Steam, Google Play, Amazon). |
| `platform` | `number \| null` | `Platform` id, set by IGDB on Amazon products only. |
| `countries` | `number[] \| null` | ISO 3166-1 numeric country codes (840 for the US), set by IGDB on Amazon products only. |
| `format` | `number \| null` | `GameReleaseFormat` id (`Digital`, `Physical`), set by IGDB on Amazon products only. |

When `external_games` has no URL, it is built from the store id for Steam, Google Play and the
Amazon products of a single country. Links from `websites` come first, the trusted ones before
the others (IGDB never marks Xbox, PlayStation and Nintendo links as trusted). The Xbox 360
Marketplace, closed in 2024, is left out: its ids are in `externalIds()`. Kartridge and Utomik
links are kept, as IGDB still lists them; `stores` keeps only the stores you name.

## localizeStoreUrl()

```ts
localizeStoreUrl(url: string, locale: Locale)
```

A store page's address in the visitor's language, when the store writes the language in it.

```ts
localizeStoreUrl(
  "https://www.gog.com/en/game/the_witcher_3_wild_hunt",
  "fr-FR",
);
// "https://www.gog.com/fr/game/the_witcher_3_wild_hunt"
```

PlayStation (`/en-us/concept/…` to `/fr-fr/concept/…`), Xbox and Microsoft (`/en-US/` to
`/fr-FR/`), Epic (`/en-US/p/…` to `/fr/p/…`) and GOG (`/en/game/…` to `/fr/game/…`). Other
addresses come back as they are. IGDB's own PlayStation and Xbox links nearly all lead to the
page in American English.

**Returns** `string`.

PlayStation, Xbox and Microsoft addresses change only for a language spoken in the locale's
country (`fr-FR` and `fr-CA`, not `fr-US`), Epic and GOG only for a language they offer. A
PlayStation product page is left alone, as its id names a region. Epic's Spanish page is the
Latin American one (`es-MX`) where `resolveLocale()` picks Latin American Spanish (`es-419`,
`es-US`, `es-AR`), else Spain's. Nintendo's stores have other addresses in each country, and an
App Store app may not exist in every one.

## storeOf()

```ts
storeOf(url: string)
```

The store a URL belongs to, from its host; null for anything else.

```ts
storeOf("https://store.steampowered.com/app/292030"); // "steam"
storeOf("https://example.com"); // null
```

An address without its `https://` is read too.

**Returns** `Store | null`. One of `"steam"`, `"epic"`, `"gog"`, `"playstation"`, `"xbox"`, `"nintendo"`, `"apple"`, `"google_play"`, `"amazon"`, `"amazon_luna"`, `"meta"`, `"itch"`, `"gamejolt"`, `"utomik"`, `"kartridge"`, `"focus_entertainment"`.

## parseStoreUrl()

```ts
parseStoreUrl(url: string)
```

The id an address names, for a pasted link or a stored one: a store's product, or a game's page on igdb.com.

```ts
parseStoreUrl(
  "https://store.steampowered.com/app/292030/The_Witcher_3_Wild_Hunt/",
);
// { store: "steam", kind: "app", id: "292030" }
parseStoreUrl(
  "www.xbox.com/en-US/games/store/the-witcher-3-wild-hunt/br765873cqjd",
);
// { store: "xbox", kind: "product", id: "BR765873CQJD" }
parseStoreUrl("https://www.igdb.com/games/the-witcher-3-wild-hunt");
// { store: "igdb", kind: "slug", id: "the-witcher-3-wild-hunt" }
```

Every address of one product gives the same id, whatever its locale, slug, case or trailing
slash, and with or without its `https://`. Null for an address without an id (Nintendo, itch.io,
a store's home page: `storeOf()` still names its store) and for any other site.

**Returns** `StoreUrlId | null`:

| Key | Type | |
|---|---|---|
| `store` | `Store` | The store the id belongs to. One of `"steam"`, `"epic"`, `"gog"`, `"playstation"`, `"xbox"`, `"nintendo"`, `"apple"`, `"google_play"`, `"amazon"`, `"amazon_luna"`, `"meta"`, `"itch"`, `"gamejolt"`, `"utomik"`, `"kartridge"`, `"focus_entertainment"`. |
| `kind` | `"app" \| "product" \| "concept" \| "xbox360_product" \| "slug" \| "id"` | What the id is in that store. |
| `id` | `string` | The id itself: `"292030"`. |

The id of a Steam app, a Microsoft Store product or a PlayStation Store concept is the uid IGDB
stores, which `findByExternalIds()` takes and `externalIds()` reads into the same `storeId`. GOG
and Epic addresses hold a slug, which IGDB's uids never are, and a page on igdb.com holds
`games.slug`. An Amazon id is the ASIN, the same on every country's site, where `storeLinks()`
keeps a link per site.

## externalIds()

```ts
externalIds(game, source?: number)
```

The ids of a game in other services (stores, Twitch, GiantBomb...), one per product, in IGDB's order.

```ts
const game = await igdb.games
  .select("external_games.external_game_source", "external_games.uid")
  .findByIdOrThrow(1942);
externalIds(game, ExternalGameSource.GOG).map((e) => e.uid); // ["1207664663", "1207664643"]
externalIds(game, ExternalGameSource.Microsoft)[0]?.storeId; // { store: "xbox", kind: "product", id: "BR765873CQJD" }
```

A game can have several ids in one source, even on Steam (versions, regions, older products). The other way, an id belongs to one game only within its source, so `findByExternalIds()` is never ambiguous.

**Select its fields** with `...externalIdFields()`: `external_games.external_game_source`, `external_games.uid`, `external_games.url`.

**Returns** `ExternalId[]`:

| Key | Type | |
|---|---|---|
| `source` | `number` | `ExternalGameSource` id: `ExternalGameSource.Steam` (1), `GOG` (5), `Microsoft` (11)... |
| `uid` | `string` | The game's id in that source, as IGDB writes it and `findByExternalIds()` takes it: a Steam appid, a GOG product id, a Microsoft Store product id or, for some Microsoft ids, `"xbox360"` and an Xbox 360 Marketplace uuid. |
| `url` | `string \| null` | IGDB's link to the product, when selected; null when IGDB has none. |
| `storeId` | `{ store, kind, id } \| null` | The store id `uid` holds, written as `parseStoreUrl()` writes it: a Steam app, a GOG product, a Microsoft Store or Xbox 360 Marketplace product, an Epic id or a PlayStation Store concept. Null for the other sources and for a uid of another form, such as the dashed uuids of some Epic ids, which go with its older `www.epicgames.com/store` links. |

What IGDB cannot link: PlayStation trophies (its PlayStation ids are store concept ids, never
CUSA, PPSA or NPWR), and Nintendo, Ubisoft, EA and Battle.net, which are not sources. Its YouTube
ids are channels, so their link is built to the channel instead of IGDB's broken video link.

An Xbox 360 Marketplace uuid can be under `XboxMarketplace`, under `Microsoft` after `"xbox360"`,
or both, as GTA V's is: `storeId` gives each as the same `xbox360_product`.

## externalId()

```ts
externalId(game, source: number)
```

The game's first id in a source, or null: `externalId(game, ExternalGameSource.Steam)` is `"292030"` for The Witcher 3.

```ts
const game = await igdb.games
  .select(...externalIdFields())
  .findByIdOrThrow(1942);
externalId(game, ExternalGameSource.Steam); // "292030"
```

See `externalIds()` for all of them. The first Microsoft id can be an Xbox 360 one, `"xbox360"` and a uuid, before the Microsoft Store id: GTA V's is. For the Microsoft Store id, read `externalIds(game, ExternalGameSource.Microsoft).find((e) => e.storeId?.kind === "product")?.uid`.

**Returns** `string | null`.

## websiteLinks()

```ts
websiteLinks(game, { kinds? })
```

The websites of a game by kind, each address once: its official site, wikis, social networks and stores.

```ts
const game = await igdb.games
  .select("websites.type", "websites.url")
  .findByIdOrThrow(1942);
websiteLinks(game, { kinds: ["official", "social"] });
// [{ kind: "official", type: 1, url: "http://www.thewitcher.com", trusted: null }, { kind: "social", type: 4, ... }]
```

The kind comes from IGDB's type. A social link with no page (`https://twitter.com/`) is left out.
`trusted` filters nothing: IGDB never sets it on official sites, community wikis and console
stores. For stores recognized from the address, with product ids and localized pages, use
`storeLinks()`.

| Option | Type | |
|---|---|---|
| `kinds?` | `("official" \| "wiki" \| "social" \| "store" \| "other")[]` | Only these kinds, in this order. Default: all, official site first, then wikis, social networks, stores. |

**Select its fields** with `...websiteLinkFields()`: `websites.url`, `websites.type`, `websites.trusted`.

**Returns** `WebsiteLink[]`:

| Key | Type | |
|---|---|---|
| `kind` | `"official" \| "wiki" \| "social" \| "store" \| "other"` | What the site is for. |
| `type` | `number \| null` | `WebsiteType` id; `label("website_types", type, locale)` of `igdb-kit/i18n` names it. |
| `url` | `string` | Its address. |
| `trusted` | `boolean \| null` | `websites.trusted` when selected, else null. IGDB never trusts official sites, wikis and console stores. |

## wikipediaLink()

```ts
wikipediaLink(game, { locale, english? })
```

The game's Wikipedia article in the language of the locale, else in English, among its websites of any type (IGDB files some under another type); null when it has neither.

```ts
const game = await igdb.games
  .select(...wikipediaLinkFields())
  .findByIdOrThrow(id);
wikipediaLink(game, { locale: "ja-JP" }); // { url: "https://ja.wikipedia.org/wiki/…", language: "ja", match: "locale" }
```

Few of IGDB's Wikipedia links are in another language than English, most of these in Japanese.

| Option | Type | |
|---|---|---|
| `locale` | `Locale` | The visitor's locale: `"fr-FR"` for the French article. |
| `english?` | `boolean` | Fall back on the English article. Default true. |

**Select its fields** with `...wikipediaLinkFields()`: `websites.url`.

**Returns** `WikipediaLink | null`:

| Key | Type | |
|---|---|---|
| `url` | `string` | `https://<language>.wikipedia.org/...`, the desktop address even for a mobile link. |
| `language` | `string` | Wikipedia's code of the article's language, from its address: `"ja"`, `"no"` for Bokmål. |
| `match` | `"locale" \| "english"` | `"locale"` when the article is in the language of the locale, `"english"` for the fallback. |

## videoLinks()

```ts
videoLinks(game)
```

The videos of a game as YouTube links, in IGDB's order: every `video_id` IGDB has is a YouTube id.

```ts
const game = await igdb.games
  .select("videos.video_id", "videos.name")
  .findByIdOrThrow(119133);
videoLinks(game).find((v) => v.kind === "trailer")?.embedUrl; // "https://www.youtube.com/embed/D1mDo1CEMuE"
```

`kind` comes from the name: a teaser, a trailer (launch, announcement, gameplay trailers), a gameplay video or demo, an intro, or anything else (developer diaries, interviews).

**Select its fields** with `...videoLinkFields()`: `videos.video_id`, `videos.name`.

**Returns** `VideoLink[]`:

| Key | Type | |
|---|---|---|
| `kind` | `"trailer" \| "gameplay" \| "teaser" \| "intro" \| "other"` | What the video shows, read from its name. |
| `name` | `string \| null` | IGDB's name ("Launch Trailer", "Gameplay Video"), in English; null when IGDB has none. |
| `video_id` | `string` | The YouTube id. |
| `url` | `string` | `https://www.youtube.com/watch?v=…` |
| `embedUrl` | `string` | `https://www.youtube.com/embed/…`, for an `<iframe>`. |
| `thumbnailUrl` | `string` | `https://i.ytimg.com/vi/…/hqdefault.jpg`, 480x360, which every video has. |
