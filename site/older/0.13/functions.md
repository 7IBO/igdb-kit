# Functions

What igdb-kit exports and what its queries can do. Each topic has its page, with the options, what a call returns and an example.

## [Client](/functions/client)

- `createIGDB()`: Creates the client.
- `batch()`: Runs several queries, views and tasks together, and returns each result under its key with its own type.
- `searchAll()`: Searches games, characters, collections, platforms and themes at once, and returns typed hits, told apart by `kind`.
- `expand()`: Replaces the ids under `key` in each row by the rows `target` returns, in one batched call.
- `defineView()`: Defines games with data from other endpoints attached, each under its key.
- `popularitySnapshot()`: Today's PopScore rows, one ranked array per type, for a history of your own.
- `raw()`: Sends a raw Apicalypse body to a path (`games`, `games/count`, `multiquery`).

## [Building a query](/functions/query)

- `select()`: Fields to return, as paths.
- `exclude()`: Leaves selected fields out of the response, at any depth.
- `where()`: Filters with a typed builder (`g => g.rating.gte(80)`) or a raw Apicalypse condition.
- `search()`: Full-text search, on searchable endpoints only and never with `sort()`.
- `sort()`: Sorts on one scalar field of this endpoint.
- `limit()`: Number of results, 0 to 500.
- `offset()`: Skips this many results, to read a page.
- `cache()`: Caches the response for `ttlMs` in the client's `cache` store (memory by default), or disables caching for this query with `false`.
- `linkedBy()`: The field of this query's rows that points to games, for a view (`with`) and `findByGames()`, when it is not the endpoint's own `game` field.
- `execute()`: Sends the query, with options for this call alone.
- `toApicalypse()`: The Apicalypse body this query sends.
- `defineSelection()`: Names a reusable set of fields, checked like `select()`, so a "card" shape can be shared between queries, views and your own types.
- `MAX_LIMIT`: IGDB rejects `limit` above 500 (with a 403).

## [Reading rows](/functions/rows)

- `first()`: The first result, or null.
- `firstOrThrow()`: The first result; throws `NotFoundError` when nothing matches.
- `findById()`: The row with this id, or null.
- `findByIdOrThrow()`: The row with this id; throws `NotFoundError` when it does not exist (or the `where` excludes it).
- `findByIds()`: The rows with these ids, in the order given.
- `findBy()`: The rows whose `field` points to each of these ids, such as the editions of games, their DLCs or the subsidiaries of companies, as a map from id to rows.
- `findByGames()`: The rows that point to each of these games, such as their `release_dates`, `websites`, `game_time_to_beats` or `characters`, as a map from game id to rows.
- `count()`: Number of rows matching the `where` (and `search`).
- `withCount()`: The page and the total number of matches in one call (from the `x-count` header).
- `iterate()`: Iterates over every match with an id cursor (`where id > last; sort id asc`), `pageSize` (1 to 500, default 500) at a time, fewer when the selected rows are heavy.
- `sync()`: Every match, page by page, to copy an endpoint into your own storage.
- `removed()`: The ids among these that IGDB no longer has, each with the reason and the replacement when IGDB gives them.

## [Queries on games](/functions/games)

- `popular()`: The most popular games by one PopScore type, such as `PopularityType.IGDBPlaying` or `PopularityType.SteamGlobalTopSellers`, each with its score.
- `weightedPopular()`: The most popular games by a mix of PopScore types, each with its weight.
- `releases()`: The release calendar of a window.
- `family()`: A game and every game related to it, in one request.
- `series()`: The games of a series (`collections`), such as The Legend of Zelda, 106, in release order, each with the series it is in and whether it is a spin-off.
- `catalog()`: The games of a company, each with its roles in it.
- `match()`: The games a title from a store, a launcher or a list may be, best first, each with a score from 0 to 1 and the title that matched.
- `findByExternalIds()`: The games behind store ids, such as Steam app ids, as a map from each id found to its game.
- `rankChanges()`: The moves of each PopScore ranking between two snapshots of `popularitySnapshot()`.

## [Conditions](/functions/conditions)

- `Numbers`: `eq()`, `ne()`, `gt()`, `gte()`, `lt()`, `lte()`, `in()`, `notIn()`
- `Dates`: `eq()`, `ne()`, `gt()`, `gte()`, `lt()`, `lte()`, `between()`, `in()`, `notIn()`
- `Texts`: `eq()`, `ne()`, `in()`, `notIn()`, `startsWith()`, `endsWith()`, `contains()`
- `Yes or no`: `eq()`, `ne()`
- `Lists`: `any()`, `all()`, `none()`, `exactly()`
- `Any field`: `isNull()`, `notNull()`
- `named()`: The relation points to one of the rows with these names, written in full.
- `and()`: Every condition must hold.
- `or()`: At least one of the conditions must hold.
- `mainGames()`: Full games, as a catalog lists them.
- `developedBy()`: Games one of these companies developed (`involved_companies` with `developer`).
- `publishedBy()`: Games one of these companies published, regional publishers included.
- `releasedIn()`: Games with a release date matching every option at once.
- `supportsLanguage()`: Games in a language.
- `playableTogether()`: Games that several people can play together, from `multiplayer_modes`, where every condition holds for one row.
- `MAIN_GAME_TYPES`: The game types of full games.

## [Release dates](/functions/releases)

- `releaseDate()`: The release date to show for a game, with its precision and status.
- `releasesByPlatform()`: One release per platform, chosen as `releaseDate()` does, sorted by date (TBD last).
- `regionalReleases()`: One release per region, sorted by date.
- `formatReleaseDate()`: A release date as text in the visitor's language, from what `releaseDate` or `releases()` gives.
- `releaseRegionName()`: The name of a `ReleaseDateRegion` in the visitor's language.
- `eventTime()`: When an event starts, in the visitor's language and time zone.
- `toDate()`: A `Date` from an IGDB timestamp (Unix seconds), such as `first_release_date`.
- `toUnix()`: Unix seconds, the unit of IGDB's timestamps, of a `Date`, a `"YYYY-MM-DD"` or ISO string, or a number of seconds.

## [Names](/functions/names)

- `localizedName()`: The name of a game for a locale (`ja-JP`, `zh-TW`, `fr-FR`), with fallbacks.
- `localizedCover()`: The cover to show for a locale.
- `localization()`: The localization of a game for a locale (`ja-JP`, `ko`, `en-GB`).
- `alternativeTitles()`: The alternative names of a game, each with what its comment says.
- `parseAlternativeName()`: Reads the free-text `comment` of an `alternative_names` row.

## [Languages and labels](/functions/languages)

- `languages()`: The languages of a game, each with its audio, subtitles and interface support, the visitor's first when `locale` is given.
- `supportsLanguage()`: Whether a game has audio, subtitles and interface in the visitor's language (any of the locale's IGDB languages: Spanish (Spain) counts for `es-MX`).
- `languageName()`: The name of a language in the visitor's language.
- `countryName()`: The name of a country from an ISO 3166-1 code, numeric as IGDB stores them (`companies.country`, `external_games.countries`: 250) or alpha-2 (`"FR"`).
- `resolveLocale()`: What IGDB data a locale (`"fr-FR"`, `"ja"`, `"zh-Hant"`, `"pt_BR"`) picks.
- `createLabels()`: Labels of IGDB's fixed values in the visitor's language.
- `label()`: The label of a row in the visitor's language, from its id or from the row itself.
- `description()`: The description of a release status or collection type, as `label()` does labels.
- `entries()`: Every id of an endpoint with its label, in IGDB's id order.
- `en`: English labels of IGDB's fixed values, with IGDB's typos and lowercase names fixed.

## [Images and logos](/functions/images)

- `imageUrl()`: URL of an IGDB image from its `image_id` (covers, screenshots, artworks, logos...), or from the `url` field IGDB returns (always `t_thumb`, without protocol).
- `imageSrcSet()`: A `srcset` for an IGDB image, its size at 1x and 2x for high-density screens.
- `bestImage()`: The image to show for a game, with its size.
- `bestLogo()`: The logo to show for a game, from its rows of `logos` (see `logoFields()`).
- `artworkType()`: The type of an artwork as an `ImageType` id.

## [Companies](/functions/companies)

- `companies()`: The companies of a game by role, each company once per role, in IGDB's order.

## [Stores and links](/functions/links)

- `storeLinks()`: The store pages of a game, one per product, from its `websites` and `external_games`.
- `localizeStoreUrl()`: A store page's address in the visitor's language, when the store writes the language in it.
- `storeOf()`: The store a URL belongs to, from its host; null for anything else.
- `parseStoreUrl()`: The id an address names, for a pasted link or a stored one.
- `externalIds()`: The ids of a game in other services (stores, Twitch, GiantBomb...), one per product, in IGDB's order.
- `externalId()`: The game's first id in a source, or null.
- `websiteLinks()`: The websites of a game by kind, each address once.
- `wikipediaLink()`: The game's Wikipedia article in the language of the locale, else in English, among its websites of any type (IGDB files some under another type); null when it has neither.
- `videoLinks()`: The videos of a game as YouTube links, in IGDB's order.

## [Ratings and age ratings](/functions/ratings)

- `ratingOf()`: The rating to show for a game.
- `ageRating()`: The age rating a game has from one organization, from the first of several that rated it, or for the visitor's country.
- `ageRatings()`: Every age rating of a game, one per organization (the strictest when there are two).

## [Playtime and players](/functions/play)

- `timeToBeat()`: The playtime to show from a `game_time_to_beats` row.
- `playtimes()`: The three averages of a `game_time_to_beats` row, for a page that shows them side by side.
- `formatPlaytime()`: A playtime in seconds as a localized duration.
- `multiplayer()`: Multiplayer support per platform from `multiplayer_modes`, which few games have.
- `platformVersions()`: The versions of a platform (PlayStation 4, Slim, Pro; Switch, Lite, OLED) with their release dates, earliest first, undated last.

## [Related games](/functions/relations)

- `gameKind()`: What a game is, for a badge or to sort a list.
- `parentGame()`: The game this one belongs to, or null for a standalone game.
- `relatedGames()`: The games a game relates to, from its own fields, with no request.
- `groupByParent()`: Groups the editions and ports of a list of games (a company's catalog, search results, a player's library) under their original, with no request.
- `franchisesOf()`: The franchises of a game, the main one apart.
- `duplicateCandidates()`: Pairs of games that are likely the same game entered twice in IGDB, best first, for a person to check.

## [Errors](/functions/errors)

- `IGDBError`: Base class of every error of a request, whether IGDB, Twitch or igdb-kit refuses it.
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

## [Cache, tokens and rate limit](/functions/stores)

- `memoryCache()`: An in-process LRU cache.
- `memoryTokenStore()`: The default token store.
- `sharedLimiter()`: The limiter shared by every client created with the same client id in this process.
- `redisCache()`: Keeps cached responses in Redis, shared by every process.
- `redisTokenStore()`: Keeps the app access token in Redis, so every process and server shares one token instead of each asking Twitch for its own (Twitch keeps only 25 active tokens per app).
- `redisLimiter()`: The IGDB quota shared through Redis.
- `LocalLimiter`: Sliding-window limiter (N starts per second) combined with a concurrency cap.
- `RedisLimiter`: The IGDB quota (4 requests per second, 8 in flight) shared by every process through Redis, with the same pause and AIMD recovery as the local limiter.
- `redisCommand()`: Turns any supported Redis client into a raw command function.

## [Webhooks](/functions/webhooks)

- `ensure()`: Registers every endpoint and operation on one handler, adding `?endpoint=…&operation=…` to its URL.
- `register()`: Registers a webhook.
- `list()`: Every webhook of your Twitch application, those IGDB deactivated included.
- `get()`: One webhook by its id, or null.
- `test()`: Asks IGDB to send the row `entityId` to the webhook now.
- `delete()`: Removes a webhook.
- `webhookRouter()`: A router of IGDB deliveries by endpoint and operation, each handler typed by both.
- `on()`: Handles one endpoint's creates, updates or deletes, or several operations at once.
- `dispatch()`: Runs the handlers of an event already checked, from `parseWebhook()` (Express, Fastify).
- `webhookHandler()`: A fetch-style handler for IGDB deliveries.
- `parseWebhook()`: Checks that a delivery comes from IGDB (its `X-Secret` header) and returns it typed by endpoint and operation.

## [Proxy and MCP server](/functions/proxy-mcp)

- `igdbProxy()`: A fetch-style handler, `(request: Request) => Promise<Response>`, that lets a browser client (`createIGDB({ proxyUrl })`) query IGDB without seeing your credentials.
- `createMcpServer()`: An MCP server for an igdb-kit client, with the tools search_games, get_game, upcoming_releases, popular_games, query and describe_endpoint.
- `serveLines()`: Feeds `server` the lines of `input` and writes its answers to `write`, until `input` ends.
- `MCP_PROTOCOL_VERSIONS`: Protocol versions this server speaks, newest first.

## [Schema](/functions/schema)

- `endpointSchema()`: An endpoint with its fields, their types and descriptions, and the fields that point to it.
- `endpointNames`: Every endpoint name, sorted.
- `jsonSchema()`: The JSON Schema of one row of an endpoint as IGDB returns it without expansion.
- `gameLink()`: The field linking an endpoint's rows to games, read from the schema.
- `REFERENCE_ENDPOINTS`: The endpoints whose rows rarely change, each small enough for one request (measured October 2026: 220 platforms, 28 languages, 23 genres, 3 regions…).
- `REFERENCE_TTL_MS`: How long `expand()` keeps a reference endpoint when its query sets no `cache()`.
- `SEARCH_KINDS`: The kinds `searchAll()` can return.
- `MAX_BLOCKS`: IGDB accepts at most 10 queries per multiquery.
