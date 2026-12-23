# Functions

Every function of igdb-kit in a line, by what it is for. The options, what a call gives and an example are in its comment, in `dist/*.d.ts`, which an editor shows on hover. The [guides](llms.txt) show the main ones at work.

## Queries

### Client

`createIGDB()` gives the client: a query for each endpoint (`igdb.games`, `igdb.platforms`) and the methods below. From `igdb-kit`.

- `createIGDB()`: Creates the client.
- `batch()`: Runs several queries, views and tasks together, and returns each result under its key with its own type.
- `searchAll()`: Searches games, characters, collections, platforms and themes at once, through the `search` endpoint, and returns typed hits narrowed by `kind`.
- `expand()`: Replaces the ids under `key` in each row by the entities `target` returns, in one batched call.
- `defineView()`: Defines games with data from other endpoints attached, each under its key.
- `popularitySnapshot()`: Today's PopScore rows, one ranked array per type, to store.
- `raw()`: Sends a raw Apicalypse body to a path (`games`, `games/count`, `multiquery`).

### Building a query

Every endpoint of the client is a query. Each method gives a new query and changes nothing in the first; nothing is sent before `await`. From `igdb-kit`.

- `select()`: Fields to return, as paths.
- `exclude()`: Leaves selected fields out of the response, at any depth.
- `where()`: Filters with a typed builder (`g => g.rating.gte(80)`) or a raw Apicalypse condition.
- `search()`: Full-text search, on searchable endpoints only and never with `sort()`.
- `sort()`: Sorts on one scalar field of this endpoint.
- `limit()`: Number of results, 0 to 500.
- `offset()`: Skips this many results, to read a page.
- `cache()`: Caches the response for `ttlMs` in the client's `cache` store (memory by default), or disables caching for this query with `false`.
- `linkedBy()`: The field that links this query's rows to games in a view (`with`) and in `findByGames()`, when it is not the endpoint's own `game` field.
- `execute()`: Sends the query, with options for this call alone.
- `toApicalypse()`: The Apicalypse body this query sends.
- `defineSelection()`: Names a reusable set of fields, checked like `select()`, so a "card" shape can be shared between queries, views and your own types.
- `MAX_LIMIT`: IGDB rejects `limit` above 500 (with a 403).

### Reading rows

What ends a query on any endpoint. `await` alone gives the rows, 10 by default.

- `first()`: The first result, or null.
- `firstOrThrow()`: The first result; throws `NotFoundError` when nothing matches.
- `findById()`: The entity with this id, or null.
- `findByIdOrThrow()`: The entity with this id; throws `NotFoundError` when it does not exist (or the `where` excludes it).
- `findByIds()`: The entities with these ids, in the order given.
- `findBy()`: The rows whose field `field` points to each of these ids, as a map from id to rows.
- `findByGames()`: The rows linked to each of these games, as a map from game id to rows.
- `count()`: Number of entities matching the `where` (and `search`).
- `withCount()`: The page and the total number of matches in one call (from the `x-count` header).
- `iterate()`: Iterates over every match with an id cursor (`where id > last; sort id asc`), `pageSize` (1 to 500, default 500) at a time, fewer when the selected rows are heavy.
- `sync()`: Every match, page by page, to copy an endpoint into your own storage.
- `removed()`: The ids among these that IGDB no longer has, for a local copy.

### Queries on games

What `igdb.games` has on top of the other queries. From `igdb-kit`.

- `popular()`: The most popular games for one PopScore metric (`PopularityType.IGDBPlaying`, `PopularityType.Steam24hrPeakPlayers`…), most popular first, each with its score.
- `weightedPopular()`: The most popular games by a weighted mix of PopScore types, such as `{ [PopularityType.IGDBWantToPlay]: 0.6, [PopularityType.IGDBPlaying]: 0.4 }`.
- `releases()`: The release calendar of a window.
- `family()`: A game and every game related to it, in one multiquery of six blocks.
- `series()`: The games of a series (`collections`: "The Legend of Zelda", 106), in release order, undated games last, each with the series it is in and whether it is a spin-off.
- `catalog()`: The games of a company, each with its roles in it (`developer`, `publisher`, `porting`, `supporting`), read from `involved_companies` in one pass.
- `match()`: The games a title from a store, a launcher or a list may be, best first, each with a score from 0 to 1 and the title that matched.
- `findByExternalIds()`: The games behind store ids, such as Steam app ids.
- `rankChanges()`: The moves of each PopScore ranking between two snapshots of `popularitySnapshot()`, as stored.

### Conditions

What `where((g) => …)` can say. Each field offers the operators of its type, and `games` has filters of its own. From `igdb-kit`.

- Numbers: `eq()`, `ne()`, `gt()`, `gte()`, `lt()`, `lte()`, `in()`, `notIn()`
- Dates: `eq()`, `ne()`, `gt()`, `gte()`, `lt()`, `lte()`, `between()`, `in()`, `notIn()`
- Texts: `eq()`, `ne()`, `in()`, `notIn()`, `startsWith()`, `endsWith()`, `contains()`
- Yes or no: `eq()`, `ne()`
- Lists: `any()`, `all()`, `none()`, `notAll()`, `exactly()`
- Any field: `isNull()`, `notNull()`
- `named()`: The relation points to one of the rows with these names, matched in full, ignoring case.
- `and()`: Every condition must hold.
- `or()`: At least one of the conditions must hold.
- `mainGames()`: Full games, as a catalog lists them.
- `developedBy()`: Games one of these companies developed (`involved_companies` with `developer`).
- `publishedBy()`: Games one of these companies published, regional publishers included.
- `releasedIn()`: Games with a release date matching every option at once.
- `supportsLanguage()`: Games in a language.
- `playableTogether()`: Games that several people can play together, from `multiplayer_modes`, where every condition holds for one row.
- `MAIN_GAME_TYPES`: The game types of full games.

## Showing a game

### Release dates

From the `release_dates` of a game to the date a page shows. Mostly from `igdb-kit/game`, but `toDate()` and `toUnix()` from `igdb-kit`.

- `releaseDate()`, with `releaseDateFields()`: The release date to show for a game, with its precision and status.
- `releasesByPlatform()`: One release per platform, chosen as `releaseDate()` does, sorted by date (TBD last).
- `regionalReleases()`: One release per region, chosen as `releaseDate()` does within each region (worldwide rows included as their own region), sorted by date.
- `formatReleaseDate()`: A release date as text in the user's language, from the `precision` that `releaseDate` and `releases()` work out.
- `releaseRegionName()`: The name of a `ReleaseDateRegion` in the user's language.
- `eventTime()`, with `eventTimeFields()`: When an event starts, in the user's language and time zone.
- `toDate()`: A `Date` from an IGDB timestamp (Unix seconds), such as `first_release_date`.
- `toUnix()`: Unix seconds, the unit of IGDB's timestamps, of a `Date`, a `"YYYY-MM-DD"` or ISO string, or a number of seconds.

### Names

The title and the box art of a game for a locale. From `igdb-kit/game`.

- `localizedName()`, with `localizedNameFields()`: The name of a game for a locale (`ja-JP`, `zh-TW`, `fr-FR`), with fallbacks.
- `localizedCover()`, with `localizedCoverFields()`: The cover to show for a locale.
- `localization()`: The localization of a game for a locale (`ja-JP`, `ko`, `en-GB`).
- `alternativeTitles()`, with `alternativeNameFields()`: The alternative names of a game with what their comments say (see `parseAlternativeName()`), in IGDB's order, without the executable file names (41% of all rows).
- `parseAlternativeName()`: Reads the free-text `comment` of an `alternative_names` row.

### Languages and labels

What a locale picks in IGDB, the languages of a game, and IGDB's labels in the user's language. Mostly from `igdb-kit/game`, but `createLabels()` and `en` from `igdb-kit/i18n`.

- `languages()`, with `languageFields()`: The languages of a game with their audio, subtitles and interface support, one entry per language in IGDB's order, the user's first when `locale` is given.
- `supportsLanguage()`: Whether a game has audio, subtitles and interface in the user's language (any of the locale's IGDB languages: Spanish (Spain) counts for `es-MX`).
- `languageName()`: The name of a language in the user's language.
- `countryName()`: The name of a country from an ISO 3166-1 code, numeric as IGDB stores them (`companies.country`, `external_games.countries`: 250) or alpha-2 (`"FR"`).
- `resolveLocale()`: What IGDB data a locale (`"fr-FR"`, `"ja"`, `"zh-Hant"`, `"pt_BR"`) picks.
- `createLabels()`: Labels of IGDB's reference tables in the user's language.
- `label()`: The label of a row in the user's language, from its id or from the row itself.
- `description()`: The description of a release status or collection type, as `label()` does labels.
- `entries()`: Every id of a table with its label, in IGDB's id order.
- `en`: English labels of IGDB's reference tables, with IGDB's typos and lowercase names fixed.

### Images and logos

The picture to show, and its address at the size the page needs. Mostly from `igdb-kit`, but `bestImage()` and `bestLogo()` from `igdb-kit/game`.

- `imageUrl()`: URL of an IGDB image from its `image_id` (covers, screenshots, artworks, logos...), or from the `url` field IGDB returns (always `t_thumb`, without protocol).
- `imageSrcSet()`: A `srcset` for an IGDB image, its size at 1x and 2x for high-density screens.
- `bestImage()`, with `bestImageFields()`, `coverFields()`: The image to show for a game, with its size.
- `bestLogo()`, with `logoFields()`: The logo to show for a game, from its rows of `logos` (see `logoFields()`).
- `artworkType()`: The type of an artwork as an `ImageType` id.

### Companies

Who made a game, and in which role. From `igdb-kit/game`.

- `companies()`, with `companyFields()`: The companies of a game by role, each company once per role, in IGDB's order.

### Stores and links

The store pages, sites, videos and store ids of a game. From `igdb-kit/game`.

- `storeLinks()`, with `storeLinkFields()`: Store pages of a game, from `websites` and `external_games`, one per product.
- `localizeStoreUrl()`: A store page's address in the user's language, when the address names a locale that can be changed.
- `storeOf()`: The store a URL belongs to, from its host; null for anything else.
- `parseStoreUrl()`: The id an address names, for a pasted link or a stored one.
- `externalIds()`, with `externalIdFields()`: The ids of a game in other services (stores, Twitch, GiantBomb...), one per product, in IGDB's order.
- `externalId()`: The game's first id in a source, or null.
- `websiteLinks()`, with `websiteLinkFields()`: The websites of a game by kind.
- `wikipediaLink()`, with `wikipediaLinkFields()`: The game's Wikipedia article in the language of the locale, else in English, among its websites of any type (IGDB files some under another type); null when it has neither.
- `videoLinks()`, with `videoLinkFields()`: The videos of a game as YouTube links, in IGDB's order.

### Ratings and age ratings

The score to show with its number of votes, and the age rating of the user's country. From `igdb-kit/game`.

- `ratingOf()`, with `ratingFields()`: The rating to show for a game.
- `ageRating()`, with `ageRatingFields()`: The age rating a game has from one organization, or from the first of several that rated it (`[AgeRatingOrganization.PEGI, AgeRatingOrganization.USK]`), or for the user's country with `{ locale }`.
- `ageRatings()`: Every age rating of a game, one per organization (the strictest when there are two).

### Playtime and players

How long a game takes, with how many players, and the versions of a console. From `igdb-kit/game`.

- `timeToBeat()`, with `timeToBeatFields()`: The playtime to show from a `game_time_to_beats` row.
- `playtimes()`: The three averages of a `game_time_to_beats` row, for a page that shows them side by side (main story, with extras, 100%).
- `formatPlaytime()`: A playtime in seconds as a localized duration.
- `multiplayer()`, with `multiplayerFields()`: Multiplayer support per platform from `multiplayer_modes`, which only 5.7% of main games have.
- `platformVersions()`, with `platformVersionFields()`: The versions of a platform (PlayStation 4, Slim, Pro; Switch, Lite, OLED) with their release dates, earliest first, undated last.

### Related games

Editions, DLCs, remakes and franchises, read on the rows you already have. From `igdb-kit/game`.

- `gameKind()`, with `gameKindFields()`: What a game is, for a badge or to sort a list, including the main games and bundles for which `parentGame()` returns null.
- `parentGame()`, with `parentGameFields()`: The game this one belongs to, or null for a standalone game.
- `relatedGames()`, with `relatedGameFields()`: The games a game relates to, from its own fields, with no request.
- `groupByParent()`: Groups the editions and ports of a list of games (a company's catalog, search results, a player's library) under their original, with no request.
- `franchisesOf()`, with `franchiseFields()`: The franchises of a game, the main one apart.
- `duplicateCandidates()`, with `duplicateFields()`: Pairs of games that are likely the same game entered twice in IGDB, or a port entered as a game of its own, best first, for a person to check.

## On a server

### Errors

Every error igdb-kit throws is an `IGDBError`, so one `catch` tells them from yours. Mostly from `igdb-kit`, but `WebhookError` from `igdb-kit/webhooks`.

- `IGDBError`: Base class of every error thrown by igdb-kit.
- `QueryError`: The query was rejected.
- `NotFoundError`: `firstOrThrow()` / `findByIdOrThrow()` found nothing, or a name passed to `developedBy()` / `publishedBy()` matches no company.
- `RateLimitError`: Still rate limited (429) when the retry budget ran out.
- `QueueFullError`: The request queue is full (`maxQueueSize`).
- `PayloadTooLargeError`: IGDB refused a size (413).
- `QueryTimeoutError`: IGDB gave up on the query after about 27 s (408), typically a `where` on a deeply expanded field.
- `NetworkError`: A 5xx or network failure, from IGDB or from Twitch's token endpoint, that persisted until the retry budget ran out.
- `AuthError`: Credentials are invalid or revoked, or the token was still refused after one renewal.
- `TierError`: The data exists but your API access tier does not include it (403, e.g. `content_safety_*`).
- `WebhookError`: Thrown by `parseWebhook` for a delivery that is not from IGDB or cannot be read.
- `errorFromResponse()`: Turns an IGDB error response into a typed error.

### Cache, tokens and rate limit

Where the client keeps its answers, its token and its place in IGDB's quota: in memory by default, in Redis when several processes share them. Mostly from `igdb-kit/redis`, but `memoryCache()`, `memoryTokenStore()`, `sharedLimiter()` and `LocalLimiter` from `igdb-kit`.

- `memoryCache()`: An in-process LRU cache.
- `memoryTokenStore()`: The default token store.
- `sharedLimiter()`: The limiter shared by every client created with the same client id in this process.
- `LocalLimiter`: Sliding-window limiter (N starts per second) combined with a concurrency cap.
- `redisCache()`: Keeps cached responses in Redis, shared by every process.
- `redisTokenStore()`: Keeps the app access token in Redis, so every process and server shares one token instead of each asking Twitch for its own (Twitch keeps only 25 active tokens per app).
- `redisLimiter()`: The IGDB quota shared through Redis.
- `RedisLimiter`: The IGDB quota (4 requests per second, 8 in flight) shared by every process through Redis, with the same pause and AIMD recovery as the local limiter.
- `redisCommand()`: Turns any supported Redis client into a raw command function.

### Webhooks

Registering webhooks with `igdb.webhooks`, and receiving what IGDB sends. From `igdb-kit/webhooks`.

- `ensure()`: Registers every endpoint and operation on one handler, adding `?endpoint=…&operation=…` to the URL.
- `register()`: Registers a webhook.
- `list()`: Every webhook of your Twitch app, those IGDB deactivated included.
- `get()`: One webhook by its id, or null.
- `test()`: Asks IGDB to send entity `entityId` to the webhook now.
- `delete()`: Removes a webhook.
- `webhookRouter()`: A router of IGDB deliveries by endpoint and operation, each handler typed by both.
- `on()`: Handles one endpoint's creates, updates or deletes, or several operations at once.
- `dispatch()`: Runs the handlers of an event already checked, from `parseWebhook()` (Express, Fastify).
- `webhookHandler()`: A fetch-style handler for IGDB deliveries.
- `parseWebhook()`: Checks that a delivery comes from IGDB (its `X-Secret` header) and returns it typed by endpoint and operation.

### Proxy and MCP server

IGDB for a browser through your own server, and for an assistant. Mostly from `igdb-kit/mcp`, but `igdbProxy()` from `igdb-kit/proxy`.

- `igdbProxy()`: A fetch-style handler, `(request: Request) => Promise<Response>`, that lets a browser client (`createIGDB({ proxyUrl })`) query IGDB without seeing your credentials.
- `createMcpServer()`: An MCP server for an igdb-kit client, with the tools search_games, get_game, upcoming_releases, popular_games, query and describe_endpoint.
- `serveLines()`: Feeds `server` the lines of `input` and writes its answers to `write`, until `input` ends.
- `MCP_PROTOCOL_VERSIONS`: Protocol versions this server speaks, newest first.

### Schema

IGDB's endpoints and fields as data, with no request. Mostly from `igdb-kit`, but `endpointSchema()`, `endpointNames` and `jsonSchema()` from `igdb-kit/schema`.

- `endpointSchema()`: An endpoint with its fields, their types and descriptions, and the fields that point to it.
- `endpointNames`: Every endpoint name, sorted.
- `jsonSchema()`: The JSON Schema of one row of an endpoint as IGDB returns it without expansion.
- `gameLink()`: The field linking an endpoint's rows to games, read from the schema.
- `REFERENCE_ENDPOINTS`: Small reference tables that rarely change (measured October 2026: 220 platforms, 28 languages, 23 genres, 3 regions…, all under 500 rows).
- `REFERENCE_TTL_MS`: How long `expand()` keeps a reference table when its query sets no `cache()`.
- `SEARCH_KINDS`: The kinds `searchAll()` can return.
- `MAX_BLOCKS`: IGDB accepts at most 10 queries per multiquery.

## Enums

The ids of IGDB's fixed values, by name, one enum for each table. From `igdb-kit`.

- `AgeRatingCategory`: `age_rating_categories`, as `AgeRatingCategory.PEGI_18`
- `AgeRatingContentDescriptionType`: `age_rating_content_description_types`, as `AgeRatingContentDescriptionType.Content`
- `AgeRatingContentDescriptionV2`: `age_rating_content_descriptions_v2`, as `AgeRatingContentDescriptionV2.ESRB_Violence`
- `AgeRatingOrganization`: `age_rating_organizations`, as `AgeRatingOrganization.ESRB`
- `ArtworkType`: `artwork_types`, as `ArtworkType.Artwork`
- `CharacterGender`: `character_genders`, as `CharacterGender.Male`
- `CharacterSpecie`: `character_species`, as `CharacterSpecie.Human`
- `CollectionMembershipType`: `collection_membership_types`, as `CollectionMembershipType.Member`
- `CollectionRelationType`: `collection_relation_types`, as `CollectionRelationType.Subseries`
- `CollectionType`: `collection_types`, as `CollectionType.Series`
- `CompanySize`: `company_sizes`, as `CompanySize.Employees5000Plus`
- `CompanyStatus`: `company_statuses`, as `CompanyStatus.Active`
- `CompanyType`: `company_types`, as `CompanyType.MainCompany`
- `DateFormat`: `date_formats`, as `DateFormat.YYYYMMDD`
- `ExternalGameSource`: `external_game_sources`, as `ExternalGameSource.Steam`
- `GameMode`: `game_modes`, as `GameMode.SinglePlayer`
- `GameReleaseFormat`: `game_release_formats`, as `GameReleaseFormat.Digital`
- `GameStatus`: `game_statuses`, as `GameStatus.EarlyAccess`
- `GameType`: `game_types`, as `GameType.MainGame`
- `Genre`: `genres`, as `Genre.Shooter`
- `ImageType`: `image_types`, as `ImageType.Artwork`
- `Language`: `languages`, as `Language.French`
- `LanguageSupportType`: `language_support_types`, as `LanguageSupportType.Audio`
- `NetworkType`: `network_types`, as `NetworkType.Twitch`
- `Platform`: `platforms`, as `Platform.PlayStation5`
- `PlatformFamily`: `platform_families`, as `PlatformFamily.PlayStation`
- `PlatformType`: `platform_types`, as `PlatformType.Console`
- `PlayerPerspective`: `player_perspectives`, as `PlayerPerspective.FirstPerson`
- `PopularityType`: `popularity_types`, as `PopularityType.Steam24hrPeakPlayers`
- `Region`: `regions`, as `Region.Japan`
- `ReleaseDateRegion`: `release_date_regions`, as `ReleaseDateRegion.Europe`
- `ReleaseDateStatus`: `release_date_statuses`, as `ReleaseDateStatus.FullRelease`
- `Theme`: `themes`, as `Theme.Action`
- `WebsiteType`: `website_types`, as `WebsiteType.OfficialWebsite`
