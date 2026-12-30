# igdb-kit

## 0.14.2

### Patch Changes

- 5b86cc2: A text that IGDB's firewall refuses, such as `<svg>`, now fails alone: the queries sent with it are answered.
  
  IGDB answers 403 to a query that holds a text such as `<svg>`, `onclick=` or `../`, which it takes for an attack. igdb-kit took this 403 for a refused key. It threw an `AuthError`, called `onAuthError`, and failed every query of the same request, those of other visitors included.
  
  After a 403 that gives no reason, igdb-kit now asks for one row of the endpoint. If the row comes, the key is fine: the query throws a `QueryError` whose `status` is 403 and whose message says why, and the other queries of its request are sent again without it. For the next ten seconds, a query that holds such a text goes alone, after all the others, so someone who sends hundreds of them does not hold up the rest. If the row is refused too, the key is wrong: the query throws an `AuthError` and `onAuthError` is called, as before.
  
  A page that goes through `igdbProxy()` gets the same `QueryError`. `searchAll()` sends the words of a text without these signs, except with `order: "igdb"`, which sends it as typed.

## 0.14.1

### Patch Changes

- 5645fc4: `duplicateCandidates()` no longer pairs games by a store page that three or more of them share under different names.
  
  Such a page is most often a collection: several old games sold as one on Steam, or the stories of one phone app. Each pair of its games scored up to 1. Its id now counts only for two games that also share a name. On the whole of IGDB, 373 of the 1,101 pairs at 0.85 or more came from such pages. Of the 728 left at that score, 80 were checked by hand: 65 are one game entered twice, 7 are two different games and 8 are doubtful. A game and its sequel can still pair when only those two share a page: Wing Commander and Wing Commander II, sold together on GOG, score 0.9. Look at a pair before you merge it.
- 5645fc4: A part of IGDB that is down no longer makes igdb-kit refuse a query built with its methods.
  
  When IGDB fails on a query and answers others, the query can be wrong, or a part of IGDB can be down. igdb-kit took it for wrong within 20 seconds, even with `retryTimeoutMs: 300_000`: a nightly copy stopped where it was meant to wait. The methods of a field refuse what IGDB cannot read, so their queries are now sent again for the whole of `retryTimeoutMs`, then end in a `NetworkError`. They now also refuse a number above 2,147,483,647 in `tags` or `countries`.
  
  A filter written as a text in `where()`, a `raw()` query, and every query that a page sends through `igdbProxy()` can be wrong all the same: the proxy receives a text, whatever wrote it. They are refused once IGDB has failed on them six times in a row, for a third of `retryTimeoutMs`, 30 seconds at most. By default that takes 10 to 20 seconds, where it could take 4.

## 0.14.0

### Minor Changes

- e3c6d7d: What to change in code written for 0.13, the changes that give no error first.
  
  Breaking changes:
  
  Another answer, with no error:
  
  - `companies(game)` after `companyFields()`: `developers` is `[{ id: 908, name: "CD Projekt RED" }]`, where it was `[908]`. `franchisesOf(game)` after `franchiseFields()`: `main` is `{ id: 452, name: "The Witcher" }`, where it was `452`. `/company/${developer}` becomes `/company/${developer.id}`, and TypeScript does not underline it. With fields in the parentheses, `companyFields("name")`, nothing changes.
  - `searchAll()`: other games, the best known ones first. `ne()` and `notIn()` in `where.game` keep the games whose field is empty, `alternativeTitles: false` finds a game by its own name alone, and only a hit found by another of its names has an `alternative_name`.
  - `match()`: once a game scores 0.9, only the games with that very title come.
  - A filter on the `id` of a relation, such as `g.genres.id.eq(5)` or `g.cover.id.isNull()`: it filters, where it gave every game.
  - `releasedIn()` without a platform, a region or a date, such as `g.releasedIn({})`: it leaves out the games with no release date.
  - `playableTogether()` with `platforms`: a row of `multiplayer_modes` that names no platform counts for those of its game, where it counted for all.
  - `multiplayer(game, platform)`: the same. It reads `platforms`, so add it to the `select()`. TypeScript asks for it. In JavaScript nothing does, and a row that names no platform gives `null`.
  - `cache()` on a ranking, `releases()`, `findByExternalIds()` or `match()`: it keeps all that they read. Pass the longest time you accept to show an old ranking or an old date.
  
  Another error:
  
  - A wrong query fails when it is awaited: put the `await` inside the `try`.
  - A value that IGDB refused, such as `slug.eq(undefined)`, no longer reaches it. The `QueryError` has no `status`, where it had IGDB's 400: a server that answers with `error.status`, as Express does on its own, answers 500 until you choose 400 yourself.
  - When IGDB is down, always a `NetworkError`, where it was sometimes a `QueryError`. `igdbProxy()` then answers 503, where it answered 500 or 502, and so it does when IGDB refuses your key.
  - `developedBy("")` and `publishedBy("")`: a `QueryError`, where it was a `NotFoundError`.
  
  An error, where there was an answer:
  
  - A name with a `%`, such as `developedBy("Ubisoft%")`, or a name that 500 rows have, such as `g.videos.named("Trailer")`. The entry on `named()` below has the code to write instead.
  - `g.genres.eq(5)`, `ne()`, `gt()` and the like on a field of several values, and `ne()`, `notIn()`, `gt()` and the like on its `id`. Write `any()`, `none()` or `exactly()`.
  - Numbers written as texts in a list, `any(["6", "48"])`, and `search(undefined)`.
  - `releases()` with a company that IGDB does not know, when no game comes out in that period: the list was empty.
  - `searchAll()` with `order: "igdb"` and a `where.game` that goes two relations away.
  - `searchAll()` behind `igdbProxy({ endpoints })`: it reads other endpoints than before.
  - `createIGDB({ clientId: "", clientSecret })`. In a test, give it any text.
  
  Only the types change for enums: one of another table no longer compiles, nor does your own where igdb-kit has one.
  
  Each change has its details below.
- 60d5e30: In a page, `igdb-kit/browser` starts with 29 KB of code, where 0.13 had 34, and `igdb-kit` alone now has 49.
  
  Only `createIGDB({ proxyUrl })` comes from `igdb-kit/browser`. Keep `igdb-kit` for `imageUrl()`, `Platform` and the rest, and on your server. The code of `match()`, `searchAll()`, `popular()`, `releases()` and most methods that send several requests then comes at their first call, 1 to 13 KB, and so does the code for a name in a filter, `developedBy("FromSoftware")`.
  
  A page that keeps `igdb-kit` works as before, and has all the code from the start. The sizes are those of Vite 8, compressed.
  
  On a server that does not bundle its packages, igdb-kit is now 31 files: Node.js takes 35 to 55 ms to load it when it starts, where it took 15 to 25.
  
  `igdb-kit/browser` needs a build in several files. Vite, webpack and Turbopack make one by themselves, esbuild and `bun build` with `--splitting`. A site built in one file, a service worker or a web worker of Vite 7 keeps `igdb-kit`.
  
  A page left open while a new version of your site goes online can ask for a file that is gone. igdb-kit asks for it a few times, then the call throws a `NetworkError` that says to reload the page. The first call of such a method can also send one request more: the other queries of that moment do not wait long for its code.
- dc9fab5: `cache()` keeps an answer for a day, and `match()` takes a title alone.
  
  `igdb.genres.select("name").cache()` threw without a duration, and `match("Dark Souls III")` without an object. The longer forms stay: `cache(3600_000)` keeps an answer for an hour, and `match({ name, platforms, year })` tells apart the games that share a title.
- 0c9c559: `cache()` keeps the whole answer of `popular()`, `weightedPopular()`, `releases()` and `findByExternalIds()`.
  
  It kept their games only: the ranking, the release dates and the store products were asked again each time. They now age with the games: `cache(7 * 86_400_000).popular(PopularityType.IGDBPlaying)` keeps the same ranking for a week. With heavy fields, the second call can still ask for the games once more: igdb-kit has just learned what they weigh, and reads fewer at a time.
  
  Breaking changes:
  
  - A ranking or a release date can be as old as the time given to `cache()`, where it was read again at each call. Pass the longest you accept.
- 0c9c559: `releases()` and `findByExternalIds()` take one request where they took two or more, and `releases()` gives a whole year of one publisher.
  
  IGDB now filters the release dates and the store products by their game, and sends the game with each one. A month on PlayStation 5 is one request, and the games rated 80 or more of a month, with all their fields, are two, where they were twelve. The games still come in a second request when their fields are heavy, with an `exclude()`, and when the `where` goes two relations away, as `g.involved_companies.company.country` does, or is longer than 2,000 characters.
  
  `maxRows` counts the dates of the games that match, and no longer every date of the window: `publishedBy("Nintendo")` over 2025 reads 56 dates, where it threw at 47,000. Only a `where` that goes two relations away, or that long, still counts them all.
  
  A store id with several products gives the first game that passes the `where`: it was missing when the first product's game did not.
  
  Breaking changes:
  
  - `releases()` with a company that IGDB does not know gives a `NotFoundError` whatever the window. The list was empty when no game came out in it.
- 2941ab1: `named()` and `developedBy()` find a name whatever its accents, and suggest the closest one when it has a typing mistake.
  
  `developedBy("Eidos Montreal")` counts 51 games, where it counted 1: IGDB holds this studio twice, with the accent and without. `g.collections.named("pokemon")` finds the 112 games of Pokémon, where it found none.
  
  A wrong name gets the closest ones, even when it is only the first word of a longer one: `No company named "Betesda". Did you mean "Bethesda Softworks" or "Bethesda Game Studios"?`. A typing mistake got none before. Of several wrong names, each has its own, five at most, and `suggestions` holds them all.
  
  A field gets one too: `Unknown field "naem" on Game. Did you mean "name"?`.
  
  Breaking changes:
  
  - `developedBy("Ubisoft%")` gives a `NotFoundError`. `%` and `_` stood there for any characters, by accident. Ask for the companies, then for their games:
  
    ```ts
    const studios = await igdb.companies
      .select("name")
      .where((c) => c.name.startsWith("Ubisoft"))
      .limit(500);
    const ids = studios.map((studio) => studio.id);
    const games = await igdb.games.select("name").where((g) => g.developedBy(...ids));
    ```
  
  - A name that 500 rows or more have gives a `QueryError`, where only the first 500 counted: `g.videos.named("Trailer")` gave 482 games of 64,778. Compare the text: `g.videos.name.eq("Trailer", { caseSensitive: false })`.
  - `developedBy("")` and `publishedBy("")` give a `QueryError`, where they gave a `NotFoundError`.
- dc9fab5: The types refuse an enum of another table, such as `Genre.Shooter` in a filter on platforms.
  
  `Genre.Shooter` is 5, and so is `Platform.Wii`: `g.platforms.any(Genre.Shooter)` gave the games on Wii. `Region.Europe` is 4, New Zealand's number in `ReleaseDateRegion`: `releasedIn({ regions: Region.Europe })` read New Zealand's dates. Neither compiles now. The same goes for `findById()`, the functions of `igdb-kit/game` and the labels of `igdb-kit/i18n`.
  
  A number still goes everywhere, such as the id of a row, or of one that IGDB added since. Nothing changes when the code runs.
  
  Not checked: the id of a table without constants, such as a game's or a company's; the ids given to `sync()`; the keys of `weightedPopular()`; `gt()`, `gte()`, `lt()` and `lte()`; a list that also holds a value typed `number`, as in `platforms: [id, Genre.Shooter]`; and a list written inside the filter of an `id`, as in `p.id.in(...[5, Genre.Shooter])`.
  
  `PlatformId`, `GenreId` and the like are the types of these ids, for your own functions. `PlatformId` takes a constant of `Platform` or a value typed `number`, and `IdOf<Platform>` any number written in the code too.
  
  A list of constants takes a value typed `number`: `[GameType.DLC, GameType.Season].includes(type)` compiles, where TypeScript refused `type`.
  
  Breaking changes, in types only:
  
  - An enum of another table no longer compiles for an id that has its own, such as a platform's or a region's. The message names the table: `IdOf<Platform>` takes `Platform.PlayStation5`.
  - Neither does an enum of your own there. Use igdb-kit's, or `Number(Mine.PS5)`.
  - A `switch` that mixes numbers and constants is no longer seen as complete, such as one over `167 | 169` with `Platform.PlayStation5` and `Platform.XboxSeriesXS` as its cases, or the other way round. Use constants on both sides: their type is `PlatformId.PlayStation5 | PlatformId.XboxSeriesXS`.
  - A function of your own that takes two ids of one type, `<T extends number>(a: T, b: T)`, refuses a constant beside a number written in the code. Say the type: `pick<number>(Platform.PlayStation5, 6)`.
  - Two versions of igdb-kit in one project may refuse each other's constants. Keep one, or pass `Number(Platform.PlayStation5)`.
- 0c9c559: Several `findById()` started together become one query: a page of sixty cards takes one request, where it took six.
  
  Each card of a page asks for its own game: igdb-kit already put ten of these queries in a request, and now asks for all the ids at once, up to 500. Sixty light cards came in 0.1 second, where they took 1.1. It joins the queries on one endpoint with the same fields and the same `where`, and each caller gets its own row, or `null`. `findByIds()` calls join too. When they take too long together, the cards are asked for again ten at a time.
  
  A query with `search()` or `named()`, `multiquery: false` and a request alone with `batch: false` go as before.
  
  `findById()` with an id above 2,147,483,647, which IGDB refuses, gives `null`.
- b97386c: `match()` finds more games by their store title, takes the wrong one half as often, and asks IGDB half as much.
  
  Of 660 titles from six stores, 630 lead to their game, where 567 did, and 8 to another one, where 18 did. A title is read as a store writes it: “It Takes Two - Digital Version”, “Minecraft for Windows 10”, “Forza Horizon 5 Édition Standard”, two names in one (“Resident Evil 5 / Biohazard 5”), a year (“DOOM (2016)”, “God of War (2005) - Gold Edition”), or accents left out (“Pokemon Ecarlate”).
  
  From a score of 0.9 on, the title is the game's: 596 of the 660 are right, and 3 wrong. The 0.95 that the guide gave until now still works, with five games fewer.
  
  A title takes one request, a second one when no game reaches 0.9, and one more when the query selects a field that it does not compare, such as a cover. A `where` is asked with the title, where it took a request of its own. Titles asked for at the same time share them: sixty take 22 requests and 6 seconds, where they took 109 and 28. `cache()` keeps everything a title asks for: the same title a second time took one more request, and takes none.
  
  Breaking changes:
  
  - Once a game reaches 0.9, only the games with that very title come: `match({ name: "Hitman" })` gives the two called Hitman, where it gave five. To let a person choose, use `searchAll()`; for the editions of a game, ask `family()`.
- dc9fab5: A missing key says so as the client is created, and a refused one says where to look.
  
  A client without its `clientId` was created all the same, and each query then failed on Twitch's `invalid client`. It throws an `AuthError` at once, as it did without a secret, and says what is missing and how to get it. So does a key that is no text, such as a promise that is not awaited.
  
  A key that Twitch refuses comes with Twitch's own words, `Twitch refused the key (403, invalid client secret)`, and the page to compare it with. A refused `accessToken` says that it has expired, or belongs to another `clientId`. When a proxy or a firewall answers in Twitch's place, the message says that instead of blaming the key.
  
  Spaces and line breaks around a key are left out. A key read from a file often ends with one, and Twitch refused it.
  
  Breaking changes:
  
  - `createIGDB({ clientId: "", clientSecret })` throws. In a test that never reaches Twitch, give it any text.
- dc9fab5: `companyFields()` and `franchiseFields()` bring the names of the companies and of the franchises, where they brought their ids.
  
  igdb-kit names a genre or a language from its id, and has no list of companies to do so. `companies(game).developers` now gives `[{ id: 908, name: "CD Projekt RED" }]`, where it gave `[908]`. The fields you name come instead of the name, as before: `companyFields("name", "logo.image_id")`.
  
  `searchAll()` with `companyFields()` now sends two requests, one for the hits, then one for their companies.
  
  Breaking changes:
  
  - After `companyFields()` or `franchiseFields()` without a field, `companies()` and `franchisesOf()` give objects: read their `id`. TypeScript does not underline one in a text, such as `/company/${developer}`. For the ids alone, select the fields themselves: `"involved_companies.company"` and its roles, or `"franchise"` and `"franchises"`.
- 6d43b17: `playableTogether()` and `multiplayer()` no longer give a game players on a platform it never came out on.
  
  One row of `multiplayer_modes` in six names no platform. It was read as true on every one: four players on a Switch gave 2,155 games, Donkey Kong 64 among them. Such a row now counts for the platforms of its game alone, and the filter gives 536.
  
  Breaking changes:
  
  - `g.playableTogether({ platforms })` gives fewer games. A game whose row names no platform, and that has none itself, is left out too.
  - `multiplayer(game, platform)` reads `platforms`: add it to the `select()`, or write `...multiplayerFields()`, which holds it. The answer is `null` for a platform that neither a row nor the game names.
- dc9fab5: A query is typed as a promise, for what expects one, such as the `queryFn` of TanStack Query.
  
  With `queryFn: () => igdb.games.select("name").first()`, `data` is typed as the game. It was typed as the query, and needed an `async` function around it. A view is a promise too.
  
  Nothing changes when the code runs: a query sends nothing before it is awaited, and is sent again each time.
- 5429d1c: A query that IGDB fails on is refused in 10 to 20 seconds, and the queries sent with it are answered.
  
  A text in a list of numbers, `where platforms = ("167")`, gets the same 500 as when IGDB is down. igdb-kit sent it again for 27 seconds, and the queries grouped with it failed too. Among ten, the nine others are now answered in about 3 seconds. Finding the wrong one takes about 20 requests, twice as many as before.
  
  After such a 500, igdb-kit asks for one row of the same table. If the row comes and the query still fails, six times in a row, the query is at fault: it throws a `QueryError` that says so, a 400 through `igdbProxy()`. Otherwise IGDB is down, and igdb-kit tries again until `retryTimeoutMs`.
  
  The methods of a field refuse such a value before it leaves: this is for `where()` written as a text, and for `raw()`.
  
  Breaking changes:
  
  - While IGDB answered 500 to every query, yours threw a `QueryError`; it now throws a `NetworkError`, as for IGDB's other failures. So does a query that IGDB fails on when `retryTimeoutMs` is too short for the six tries, which can take 20 seconds: its message names both causes. Where your code handles an outage, look for a `NetworkError`.
- 0c9c559: `popular()` and `weightedPopular()` with a `where` read less: the twenty most awaited games take four requests, where they took six.
  
  The matching games are counted with the first request, and the pages of the ranking read next are as many as the first one calls for. When 500 games match or fewer, two requests are enough, or three when their fields are heavy: such games are read once they are ranked, and only those of the page.
  
  The rankings are the same, but for games with equal values: they now come in the order of their ids.
- e3c6d7d: A wrong query rejects when you await it, instead of throwing as you write it: one `.catch()` gets every error.
  
  `igdb.games.limit(Number(size)).then(show).catch(fail)` threw before its `.catch()` was attached when `size` was not a number, which can stop a server. The same went for a wrong field, sort or id. Nothing is sent, as before. In a `batch()`, a wrong field, value, sort or limit stops the other queries too.
  
  Breaking changes:
  
  - Put the `await` inside the `try`: a wrong query now fails there. `toApicalypse()`, `defineView()` and `defineSelection()`, which give no promise, still throw at once.
- 2941ab1: `releasedIn()` without a platform, a region or a date leaves out the games that have no release date.
  
  For IGDB, a game with no release date has an empty status too, which is what `releasedIn()` asks for by default.
  
  Breaking changes:
  
  - `g.releasedIn({})` gave 395,900 games, 62,200 of them with no date: it now gives the others. To keep them too, write `or(g.releasedIn({}), g.release_dates.isNull())`. The same goes for a `releasedIn()` that has `statuses` alone, with `null` among them.
- b97386c: `searchAll()` finds what is being typed, puts the games people look for first, and takes one request.
  
  It reads the names themselves. It asked IGDB's `search` before, which waits for whole words, gives the rows added last, and lacks some titles in other languages. “cyberpu” now finds Cyberpunk 2077, and “witcher3”, “dont starve” and “pokemon ecarlate” find their games, where they found nothing. Of 99 known games typed up to 60% of their name, 93 are in the first five hits, where 55 were.
  
  How well a name answers the text and how known the game is count together: “souls” gives Dark Souls III before the games called Souls. `order: "igdb"` keeps IGDB's own order and its own words.
  
  A common word such as “super” took four requests, and takes one. A second one leaves when no name holds every word (“zelda botw”), and one more for a heavy selection: a `*`, the games of a series, or fields that cross more than five relations in all (two for `involved_companies.company.name`). On thirty common texts, the median answer takes 0.30 second where it took 0.20, and the slowest 0.48 where it took 0.92.
  
  `where: { game: … }` takes `g.mainGames()`, `g.developedBy()` and `g.supportsLanguage()` too. `maxRows` is deprecated and does nothing.
  
  Breaking changes:
  
  - The list is another one, in another order: “zelda” gave Zelda, Zelda II and Zelda: The Wand of Gamelon first, and now gives Breath of the Wild, Ocarina of Time and A Link to the Past. No option gives the former order back.
  - Only a hit found by another of its names has an `alternative_name`. With `order: "igdb"`, every hit that has other names keeps it.
  - `alternativeTitles: false` finds a game by its own name alone: “gta 5” no longer finds Grand Theft Auto V. Remove it if you had it to save a request: the other titles are read in the same one.
  - `ne()` and `notIn()` in `where.game` keep the games whose field is empty, as they do in `igdb.games.where()`.
  - `order: "igdb"` refuses a `where.game` that reaches two relations away, such as `g.involved_companies.company.country`: IGDB found few of its games, or none. Leave `order` out.
  - Behind `igdbProxy({ endpoints })`, let through `games`, `alternative_names`, `game_localizations` and `search`, and for the other kinds `characters`, `collections`, `platforms` and `themes`. Leave `maxLimit` out: under 500, a text takes several requests.
- 5429d1c: Through `igdbProxy()`, the browser gives up as soon as your server has, instead of starting again.
  
  When IGDB was down, your server tried for 30 seconds, then the browser asked it again: a visitor waited about 75 seconds, for 26 requests to IGDB. They now wait 27, for 10. When IGDB did not answer at all, they waited 90 seconds, and now wait 45. The browser still tries again when it cannot connect to your server, or gets a page of your host's in its place. It no longer does after 45 seconds without an answer.
  
  To give up sooner, give `retryTimeoutMs` and `attemptTimeoutMs` to both clients: with 5 seconds each, a query gives up within 5 seconds. A long list, or a batch with a query that IGDB fails on, can take 10 to 15: igdb-kit asks for it again in smaller parts.
  
  When your server gives up on a long page of `findByIds()`, `iterate()` or `sync()` because IGDB takes too long to build it, the browser now asks for it in two halves. It used to fail.
  
  The failures of the proxy itself now have the status 503: [Cloudflare puts its own page in place of a 502](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-502-504/), so the browser could not read why it failed. When Twitch refused your key, for one, it tried again for 27 seconds, then gave no reason.
  
  What IGDB did not write, such as the page of a server in between, no longer reaches the browser: the proxy says what happened in its own words, an `authorize()` that throws included.
  
  Both ends need this version: with an older one on either side, most waits stay as they were.
  
  Breaking changes:
  
  - `igdbProxy()` answered 502 when it could not reach IGDB, or when IGDB or Twitch refused its key; it now answers 503. Change the alerts and the code that look for a 502.
- 2941ab1: A wrong filter is refused before it is sent, and the error says what to write instead.
  
  TypeScript refuses most of them as you write: this is for JavaScript, and for a value that comes from a form or an address.
  
  - `g.rating.gte("90")` says `rating.gte() takes a number, got the text "90"`, where IGDB said `Syntax Error`.
  - `g.platforms.any("167")` says `platforms.any() takes ids of platforms, got the text "167": pass a number`. IGDB answers it with an error 500, so it was sent again for 30 seconds.
  - `g.platforms.contains("Play")` says `platforms holds ids: use platforms.name.contains()`.
  - A function given to `where()` that forgets its `return` says so, and `sort("rating", "DESC")` says that it takes `"desc"`.
  
  A filter on the `id` of a relation goes on the relation itself. IGDB ignores `genres.id = (5)`, with no error, and gives every game: `g.genres.id.in(5)` now sends `genres = (5)`.
  
  In JavaScript, several values can come in a list: `select(["name", "cover"])`, `and([a, b])`, `named(["RPG", "Shooter"])`. A number is a text where the field holds one: `uid.eq(730)` finds a Steam id, which IGDB refused.
  
  Breaking changes:
  
  - `g.genres.id.eq(5)`, `g.cover.id.isNull()` and the other filters on the `id` of a relation now filter. They gave every row, or an error on `g.involved_companies.company.id`.
  - On the `id` of a relation to several rows, such as `genres`, `ne()`, `notIn()`, `gt()`, `gte()`, `lt()`, `lte()` and `between()` are refused, where they left nothing out. To leave a genre out, use `g.genres.none(5)`.
  - `g.genres.eq(5)`, and `ne()`, `gt()`, `gte()`, `lt()`, `lte()` and `between()` on a field that holds several values are refused. The types never had them. IGDB reads `genres = 5` as this genre and no other: use `any()`, `none()` or `exactly()`.
  - `g.platforms.any(["6", "48"])` is refused, where such a list passed by accident. Write `any(...ids.map(Number))`.
  - `search(undefined)` is refused, where it searched for nothing and gave every row. Leave the call out.
  - The `QueryError` of a value that IGDB refused has no `status`, since nothing is sent: it had IGDB's 400. A server that answers with `error.status` has to choose 400 itself for a `QueryError`.

### Patch Changes

- 60d5e30: `cache()` works in a page opened over http, where it threw: a phone that opens the site of your computer, for example.
  
  A browser gives such a page no `crypto.subtle`, except on localhost. igdb-kit makes the keys of its cache with it, so `cache()`, `expand()` and a name in a filter threw `Cannot read properties of undefined`.
- 0c9c559: When IGDB is down, long lists fail as soon as any other query, and stop multiplying the requests.
  
  `findByIds()`, `iterate()`, `sync()`, `findByExternalIds()` and `findByGames()` read again in halves a page that takes too long. When IGDB did not answer at all, each half waited in turn: 500 games asked for by id took 225 seconds and 23 requests to fail. They now take 90 seconds and 2 requests, as any query does.
  
  After a page that times out, igdb-kit asks for one row. If it gets it, the page is too heavy, and is read in halves as before: from 100 rows when IGDB said nothing within `attemptTimeoutMs`, whatever its size when it said that it gave up. If not, IGDB is down, and the call fails once `retryTimeoutMs` has passed.
- 60d5e30: Installing igdb-kit takes half the space: 2.7 MB instead of 5.1.
  
  The package no longer holds the source maps of its own code, which only served to debug igdb-kit itself, nor a second copy of that code for `npx igdb-kit mcp`.
  
  A page that takes one function of `igdb-kit/game` gets less code too with Vite 8 or esbuild, which kept 3 KB of tables that it does not read. `releaseDate()` alone takes 2.6 KB, compressed, instead of 5.8.
- 8b134ec: `select("platforms")` always gives ids, even when another query sent with it reads the platforms' names.
  
  Two parts of a page ask for the same game: one with `select("platforms.name")`, the other with `select("platforms")`. igdb-kit sends both in one multiquery, and IGDB then answers `[{ id: 6 }]` to the second, where its type says `[6]`: `platforms.includes(6)` was false, with no error.
  
  Every relation had it, `cover` and `game_type` too, and so did a query that reads one in two places: `select("platforms", "dlcs.platforms.name")`, when its rows hold a game and one of its DLCs. They all give what their type says. `raw()` still gives the answer as IGDB writes it.
- 0c9c559: An answer that is not a list of rows, nor a count for `count()`, throws an `IGDBError`, and no cache keeps it.
  
  A gateway between your server and IGDB can say 200 with a message of its own. `findById()` then gave `null`, `count()` gave `undefined`, or the query failed later on `Cannot read properties of undefined`. `cache()` and the `cacheTtlMs` of `igdbProxy()` then gave that message again until it expired.
- dc9fab5: Several fields in one text, or a direction beside its field, say how to write them apart.
  
  `select("name, rating")` and `sort("rating desc")` are how Apicalypse says it, and igdb-kit answered `Unknown field "name, rating" on Game`. The first now says `"name, rating" holds several fields: write each in its own quotes, "name", "rating"`, and the second `sort() takes one field, then its direction: sort("rating", "desc")`.
  
  An id alone where a list goes says so: `findByIds(5)` gives `findByIds() takes a list of ids, got 5`, where it gave `ids.map is not a function`.
- e3c6d7d: Two identical queries sent at the same time each get rows of their own, where they got the same ones.
  
  They still share one request. On a server that answers two visitors at once, what your code wrote on a row for the first, such as “already in your list”, was on the row of the second too. The first caller gets the rows as they came, and every other one a copy: about 1 ms for 500 games with the fields of a card.
- 5429d1c: A relative `proxyUrl` used on a server fails at once and says why, instead of after 27 seconds.
  
  `createIGDB({ proxyUrl: "/api/igdb" })` works in a page, which completes the address. In a component that Next.js also renders on the server, nothing does. The error now says to give the whole address there, or to use a client that holds the key.
  
  An address without its `https://` or its host fails at once too, in a page as on a server: `api.igdb.com/v4` as `baseUrl`, `localhost:3000/api` or `https://` as `proxyUrl`.
- 2941ab1: Behind `igdbProxy({ maxLimit: 50 })`, the functions that read 500 rows at a time read them in pages, and no longer fail.
  
  `findByIds()`, `iterate()`, `named()`, `expand()`, `releases()`, `searchAll()` and most of the others ask for more rows than they show you. The proxy refused them: `limit 500 is above this proxy's maximum of 50`. The client now learns the maximum from the first refusal, and gives the same answer in more requests.
  
  `igdb.games.limit(100)` is still refused: ask for 50, then for the next ones with `offset(50)`.
- 5429d1c: A Twitch that does not answer holds a query for 42 seconds, no longer for 84.
  
  `retryTimeoutMs` and `attemptTimeoutMs` now hold for the token as for the query. They did not: with 5 seconds each, a visitor who came while Twitch was silent still waited 84 seconds, and now waits 10. Twitch has 10 seconds to answer, or `attemptTimeoutMs` when it is shorter.
  
  The queries that wait for a token share each try and the pause after it, which is 3 seconds at most: they leave soon after Twitch works again. Servers that share a token store read it again after each pause, and use the token that one of them got.
  
  `hooks.onRetry` is now called at each failed try of the token: about three times as often while Twitch is down.

## 0.13.1

### Patch Changes

- 2dae15f: The client now works in a browser, through a proxy, and on Cloudflare Workers, where every request failed.
  
  Both refused its requests with "Illegal invocation", because it called their `fetch` as a method of its own object: a `fetch` option given to work around it can go. On Workers, each client now has its own queue too, since a request there cannot wait for another one's. Create the client inside the request, as the [guide](https://igdb-kit.7ibo.dev/guides/production#serverless) shows, and a `redisLimiter()` there too to share the 4 requests a second.
- 2dae15f: `releaseDate()` with a locale or a region gives the worldwide launch rather than the date of a later port.
  
  A region's own date came first whatever its platform. The Witcher 2, out on PC in May 2011, showed April 2012 to a French visitor: its date on the Xbox 360 in Europe. The worldwide date of another platform now wins when the region's platform came more than two weeks later everywhere, or when the region's date comes more than 90 days later. Japan, China, Korea and Asia, where games often launch months later, keep theirs in that second case. A region's TBD gives way to a worldwide date, in `releasesByPlatform()` too.
  
  Behavior change: such a date now has `match: "worldwide"`, where it had `"exact"`. A launch a few days later keeps its own: March 9, 2012 in Europe for Mass Effect 3. For the region's own date whatever the platform, use `regionalReleases()`.

## 0.13.0

### Minor Changes

- 3248045: `withCount()` also returns where its page stands: `offset`, `limit` and `hasMore`.
  
  Beside `data` and `total`, they let a list show "21–40 of 1,234" and a next button without recomputing them. `hasMore` is `offset + limit < total`: it counts the rows asked for, since IGDB leaves some pages of a search short before the last one. The new type is `CountedPage<R>`; views' `withCount()` returns it too.

### Patch Changes

- 3248045: Every function, option and result key has a description in the editor.
  
  It says what the function does in a sentence, then shows an example, checked against the types, then gives the details. `imageUrl()` lists the sizes in pixels, `ne()` and `notIn()` say that rows where the field is empty match too, and `Platform.PS5`, which does not exist, is `Platform.PlayStation5` in the example of `match()`.
- 6b59ba6: The docs are online, with queries to run in the page.
  
  [igdb-kit.7ibo.dev](https://igdb-kit.7ibo.dev) holds the guides, every function and all 91 endpoints, for the version on npm. Each page is there in Markdown too, with `.md` after its address, and [openapi.json](https://igdb-kit.7ibo.dev/openapi.json) describes IGDB's API for Postman or a client generator.
- 3248045: The `fetch` option takes any function called with an address and its options.
  
  It was typed as the platform's own `fetch`: on Bun, whose `fetch` also has `preconnect()`, a plain wrapper was a type error. One that takes `(url: string, init)` and one that takes what `fetch` takes both fit.
- 3248045: The description of 44 fields says what the field holds, where IGDB's own line was about another one.
  
  `url` is the page on igdb.com, or the address of the image at 90 px wide on an image, `games.franchises` includes the main franchise, `games.age_ratings` has one rating per board, `companies.country` is an ISO 3166-1 number. The ten fields IGDB never fills say so, with the one to read instead where there is one: `date` for `release_dates.d`. It shows in the editor, in `igdb-kit/schema` and in the MCP server.
- 3248045: The package ships `igdb.md`, IGDB's API in one file, and `functions.md`, each function of igdb-kit in a line.
  
  `igdb.md` has the key, the query language, every endpoint with its fields, the ids of the fixed values and the fields IGDB replaced: it is for an assistant, or for a project in another language. `functions.md` lists the functions by what they are for, with the enums. `llms.txt` now opens on the rules to know before writing code and on ten common tasks, each with its call.
- 3248045: A query outside `"use cache"` no longer blocks a page of Next.js 16 with Cache Components.
  
  Next.js prepares pages ahead of their visits, in `next build`, `next start` and `next dev`, and answers no `fetch` made there. The query was retried for 30 s, a visitor's identical query waited with it and failed too, and a cached function sent in the same batch kept the page from ever being ready. Such a query now waits as Next.js's own `fetch` does, apart from the others: no request, no token, no place in the rate limit. `await connection()` before a query is not needed any more.
- 3248045: `next build` no longer keeps the Twitch token in its cache on disk.
  
  In an app where the client is imported lazily, Next.js had already replaced `fetch` by its own: the token was written in `.next/cache`, and the next build used it again whatever was left of its life. It is now asked outside that cache. The `fetch` you give the client, if any, still asks for it.
- 3248045: `games.match()` finds a title that ends with its console: "PS5 Version", "for Xbox One", "Cross-Gen Bundle".
  
  "Hogwarts Legacy PS5 Version" found nothing, and "NBA 2K24 for PS5" gave the right game a score of 0.68. Both now give it 0.95, like "(PS5)" and "GOTY Edition". The names of the consoles are read in full too (PlayStation 5, Nintendo Switch 2, Xbox One & Xbox Series X|S), and so are "PC Edition" and "Windows Edition". A trademark sign between two words separates them: "Minecraft: PlayStation®4 Edition" finds its game.
- 3248045: An error about several unknown names tells them in the order of the query.
  
  `NotFoundError` listed them in the order their tables were read, which could change from one run to the next, and its `endpoint` was that of the first one read.

## 0.12.5

### Patch Changes

- b19e79f: `mainGames()` after `search()` keeps the games without a status.
  
  IGDB dropped them there: `search("zelda")` with `mainGames()` gave 18 games instead of 123. The guide and the JSDoc of `search()` say how IGDB filters a search differently.
- d39ddc9: Filters IGDB refused or answered wrong now work: a list of ratings, a checksum, `characters.akas`.
  
  - `in()` and `notIn()` on `rating`, `aggregated_rating` and `total_rating`: IGDB answered a list of them with an SQL error, after retries;
  - `eq()` and `ne()` on `checksum`, refused on every endpoint;
  - `any()` on `characters.akas` matched nothing, and `none()` left nothing out.
  
  What IGDB takes in no form throws a `QueryError` before the request: a decimal in a filter (`rating.gte(89.5)`), a part of a checksum, and a comparison on `popularity_primitives.value`, which only sorts.

## 0.12.4

### Patch Changes

- a240d34: The package ships its guides (`docs/*.md`) and an `llms.txt` that lists them, for an assistant reading `node_modules`.
  
  `docs/client.md` now names `memoryTokenStore()`, `sharedLimiter()`, `LocalLimiter`, `RedisLimiter` and `redisCommand()`.

## 0.12.3

### Patch Changes

- 4e66709: `games.award_entries` carries IGDB's own description in the types, `endpointSchema()` and `jsonSchema()`.
  
  IGDB's API docs describe it now: "Award nominations and wins for this game".

## 0.12.2

### Patch Changes

- 10c55a5: The README says which terms apply to igdb-kit, and that IGDB and Twitch neither make nor endorse it.
  
  The terms are the Twitch Developer Services Agreement and IGDB's API rules. The client stays within IGDB's rate limits by default within one process (share the limiter through `igdb-kit/redis` across processes), and the descriptions and names taken from IGDB remain IGDB's, outside the MIT license.

## 0.12.1

### Patch Changes

- d665103: IGDB's seven award endpoints, with `games.award_entries` and `events.award_ceremony`.
  
  They are `award_entries`, `award_categories`, `award_category_types`, `award_ceremonies`, `award_series`, `award_category_icons` and `award_category_type_icons`. `AwardCategoryVotingTypeEnum` has the values of `voting_type`. `gameLink("award_entries")` is `"game"`, so `findByGames()` reads a game's nominations. Their descriptions come from IGDB's API docs, which list them since December 2026. docs/display.md shows how to select a game's awards.

## 0.12.0

### Minor Changes

- 3f02d59: `duplicateCandidates()` in `igdb-kit/game` finds the games likely entered twice in IGDB.
  
  It returns pairs of games that are one game entered twice, or a port entered as a game of its own, each with a score from 0 to 1, its reasons and its conflicts. Editions, DLCs and other content, remakes and remasters next to their original, and games IGDB already links are left out. `duplicateFields()` lists the fields it reads.

## 0.11.0

### Minor Changes

- e3567b5: The client option `labels` lets `named()` match in other languages: `g.genres.named("Jeu de rôle")`.
  
  It takes dictionaries of `igdb-kit/i18n`: with `labels: [fr]`, this one filters on the RPG genre. It sends no request more. On reference tables, `named()` now also ignores accents and full-width forms (kana keep their voicing marks), and a name that matches nothing suggests the label that contains it when IGDB's name does not.
- 8998633: `ratingOf(game)` of `igdb-kit/game` returns the rating to show, with its count and its source.
  
  `ratingOf(game, { prefer?, minCount? })` returns `{ value, count, source }`: the first of IGDB's total, critics' and users' ratings (`prefer`, total by default) with at least `minCount` votes, else null. `ratingFields(...sources)` lists the fields it reads. New types `GameRating`, `RatingFields`, `RatingOptions` and `RatingSource`.
- d47c73f: `webhookRouter({ secret })` of `igdb-kit/webhooks` routes IGDB's deliveries to typed handlers.
  
  With `.on(endpoint, operation | operations, handler)`, a create or an update gets the entity, a delete its `{ id }`, typed by endpoint. `hooks.handler` answers deliveries like `webhookHandler`, `hooks.dispatch(event)` runs the handlers of an event from `parseWebhook()`, and `igdb.webhooks.ensure({ url, secret, routes: hooks.routes })` registers only the pairs the router handles. `ensure()` now throws a `TypeError` when given both `endpoints` and `routes`, neither, or `operations` with `routes`, registers a pair given twice once, and `EnsureWebhooksOptions.endpoints` is optional. `parseWebhook()` refuses an endpoint named after an object property (`constructor`). `webhookHandler`'s `onEvent` may return any value, which is awaited. New class `WebhookRouter`, new types `WebhookData`, `WebhookRoute`, `WebhookRouteEvent`, `WebhookRouteHandler` and `WebhookRouterOptions`.
- 54f6cae: `wikipediaLink(game, { locale })` of `igdb-kit/game` returns the game's Wikipedia article in the reader's language.
  
  It reads the game's websites of any type, takes the language of the locale, else English (`english`), and returns `{ url, language, match }`, or null when the game has neither. `wikipediaLinkFields()` lists the field it reads. New types `WikipediaLink`, `WikipediaLinkFields` and `WikipediaLinkOptions`.

## 0.10.0

### Minor Changes

- 5b1243f: `npx igdb-kit mcp` runs an MCP server, so that Claude Code, Claude Desktop, Cursor and other assistants can read IGDB.
  
  It runs over stdio, with your own Twitch credentials (`TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`). Its tools: `search_games`, `get_game`, `upcoming_releases`, `popular_games`, `query` (Apicalypse) and `describe_endpoint`, all read-only, sent through the client's rate limit and token renewal, and cached 10 minutes. `igdb-kit/mcp` exports `createMcpServer()` and `serveLines()` for your own transport or client. No new dependency. See docs/mcp.md.
- 43ac226: `hooks.onAuthError` is called when the credentials are refused, which no retry fixes.
  
  It receives `{ path, error, expiresAt }`. Twitch refusing the client id or secret reports `oauth2/token`, once per token request; `expiresAt` is when the token in use expires when only its renewal ahead of expiry was refused, else `null`. IGDB answering 401, or 403 for another reason than the API tier or the query (a token refused after its renewal, a fixed `accessToken`, a proxy's credentials) reports the request's path, once per request. New type `AuthErrorInfo`.
- cce2ac5: `rankChanges(before, after)` compares two stored snapshots of `popularitySnapshot()`.
  
  It gives one entry per game and metric, with its `status` (`entered`, `up`, `down`, `same`, `left`), the places gained, and its rank and value `before` and `after`. A metric found in only one snapshot is left out. Sends no request. New types `RankChange`, `RankChangeRow` and `RankChangeStatus`.

## 0.9.0

### Minor Changes

- 5002332: `bestImage()` and the new `bestLogo()` read `covers` and `logos`, where IGDB moved them out of `artworks`.
  
  - `bestImage(game, { covers })` takes the game's other covers (alternative, square, historical), read with `igdb.covers.select(...coverFields()).findByGames(ids)`. They come right after `game.cover` and before the artworks.
  - `bestLogo(logos, { on, includeHistorical })` picks the logo to draw on a dark or light background from the rows of `logos` (`logoFields()`), or from artworks typed as logos. New types: `BestLogo`, `BestLogoOptions`, `BestLogoRequires`, `LogoFields`, `CoverFields`, `BestImageFields`.
  - `ArtworkTypeFields` and `bestImageFields()` ask for `artwork_type` only while IGDB's schema has it, so the version generated without it compiles as it is. Versions before that one keep asking for it: upgrade when IGDB removes the field. Codegen warns when a field of `codegen/kept-deprecated.json` leaves the proto.

### Patch Changes

- b234484: 101 fields that IGDB's API docs leave without a description get one.
  
  They are in the generated types and in `endpointSchema()`: `name`, `checksum`, `alpha_channel`, the flags of `involved_companies`, the fields of `popularity_primitives` and `search`, and others. Each documented entity's JSDoc links to its section of the docs. The descriptions and deprecation notices are now refreshed from https://api-docs.igdb.com each week.

## 0.8.1

### Patch Changes

- 0964d3f: `PlatformFamily` gains SNK (7), NEC (8) and Commodore (9), added by IGDB.
- da038b0: Built with tsdown 0.23.7: the published files are split into chunks differently, with the same exports and behaviour.

## 0.8.0

### Minor Changes

- 097ef16: `alternativeTitles()` gives the language each name is written in.
  
  It is for apps that store the titles of every language: `locale` follows the rules of `localizedName()`, so it is null for a romanization, a "Russian title" in Latin letters, kana in a "Chinese title" or a "Portuguese title - translated" in English, and a name marked "original" keeps it ("BIOHAZARD" is `ja`). `inScript` says whether the name has a letter of its language's script (Han without kana for Chinese), null when the comment names no language. The script is only checked for the languages not written in Latin letters (Japanese, Chinese, Korean, the Cyrillic ones, Greek, Hebrew, Arabic, Persian, Thai, Hindi): for the others, `inScript` is true and `locale` follows the comment. `localizedName()` now reads names through this rule, which does not change the names it picks.
- bdd92a5: `releaseDate()`, `releasesByPlatform()` and `regionalReleases()` leave out offline and cancelled dates.
  
  `releases()` and `g.releasedIn()` already did. A game page no longer shows a release date for a game that never came out, nor a platform or region it was cancelled on. `statuses` still picks statuses, and `statuses: "all"`, new in these three helpers, keeps every date, Offline and Cancelled ranked last.
  
  Breaking changes:
  
  - `releaseDate()` returns `null` for a game, or a platform, whose dates are all cancelled or offline, and `releasesByPlatform()` and `regionalReleases()` leave out such platforms and regions. Pass `statuses: "all"` to get them back.
  - With a `locale` or `region`, a cancelled or offline date of that region, or a worldwide one, no longer hides a release in another region: `releaseDate()` returns that release with `match: "other_region"` (or `null` with `fallback: false`), where it returned the cancelled or offline date with `match: "exact"` or `"worldwide"`. `releasesByPlatform()` does the same for each platform.
- 777b766: `findByIds()` returns one row per id, and `sync({ ids })` reads only the rows with these ids.
  
  `findByIds()`, on a query or a view, gives a row once, where its id first appears in the list. Ids gathered from many rows, such as the covers or websites of a set of games, often repeat, and the repeated rows made an upsert such as PostgreSQL's `INSERT ... ON CONFLICT` fail.
  
  `sync({ ids })` reads only the rows with these ids, each once, page by page: for tables without `updated_at`, such as covers, websites and alternative names, it reads the rows the changed games point to without holding them all, where `findByIds()` returns them in one array. The first page goes alone and tells what a row weighs; then up to `concurrency` pages, about 64 MB, are requested or waiting at once.
  
  Breaking changes:
  
  - `findByIds([7, 7])` returned the row of 7 twice; it now returns it once. Code that matched results to ids by position already failed whenever an id was missing: key the rows by `id`.
- 53a749a: `formatPlaytime()` is typed `string | null`, as it behaves.
  
  0, a negative number and `NaN` give `null`, and IGDB stores 0 for a time not filled in.
  
  Breaking changes, in types only:
  
  - `formatPlaytime(seconds)` with a `number` was typed `string`. Give a fallback where a string is needed: `formatPlaytime(time.seconds) ?? "—"`.
- 53a749a: `gameKind(game)` in `igdb-kit/game` says what a game is: main game, DLC, remake, port, edition.
  
  For a badge or to sort a list, it returns `"main_game"`, `"bundle"`, `"edition"`, or the relation `parentGame()` names from `game_type` (`"dlc"`, `"expansion"`, `"remake"`, `"port"`…, and `"other"` for a type added to IGDB after this version or a missing `game_type`), main games and bundles included, where `parentGame()` returns null. It reads `game_type` and `version_parent`, which `gameKindFields()` selects. An edition is an `"edition"` whatever its `game_type`, as in `parentGame()`, so the Gold, GOTY and Complete editions IGDB types as bundles are editions.
- 53a749a: Each helper of `igdb-kit/game` has a list of the fields it reads, to spread into `select()`.
  
  As in `igdb.games.select("name", ...releaseDateFields(), ...companyFields("name"), ...storeLinkFields())`. A list holds everything its helper reads, where the compile-time check only asks for what the helper cannot do without: `localizedName()` compiles with `name` alone and then always returns it, and `storeLinks()` with `websites` alone misses the store pages of `external_games`.
  
  - For games: `releaseDateFields()`, `companyFields(...fields)`, `storeLinkFields()`, `externalIdFields()`, `websiteLinkFields()`, `videoLinkFields()`, `ageRatingFields()`, `localizedNameFields()`, `localizedCoverFields()`, `alternativeNameFields()`, `languageFields(...fields)`, `parentGameFields(...fields)`, `franchiseFields(...fields)`, `multiplayerFields()` and `bestImageFields()`.
  - `timeToBeatFields()` for `game_time_to_beats`, `eventTimeFields()` for `events` and `platformVersionFields(...fields)` for `platforms`.
  - The fields you name go on the rows the helper returns as selected: `companyFields("name")` selects `involved_companies.company.name`, `languageFields("native_name")` `language_supports.language.native_name`, and `companyFields()` the companies as ids.
  - `releaseDateFields()` and `platformVersionFields()` include IGDB's English label, `human`, and `ageRatingFields()` the label of the rating category, for a category added to IGDB after this version.
  
  The docs say that `age_ratings.*` alone is not enough for `ageRating()`, which reads the content descriptors as text.
  
  Breaking changes, in types only:
  
  - `relatedGameFields(...fields)` with a `string[]` that may be empty no longer compiles, as with `companyFields()`, `languageFields()`, `parentGameFields()` and `franchiseFields()`: empty, it selects the related games as ids, where its type said objects with these fields. Call `relatedGameFields()` for ids, or name the fields, one by one or as a tuple.
- 097ef16: `games.match()` and `searchAll()` keep the voicing marks of kana, and compare Korean titles by syllable.
  
  "パズルボブル" and "バズルボブル" both scored 1 for either title, and "ポケモン" was read as the two words "ホ ケモン", so "ケモン" ranked it as a word start. Korean titles are now compared by syllable, and Arabic letters with a hamza are no longer split, which moves the scores of titles that only resemble each other.
- 097ef16: Latin American Spanish follows `resolveLocale()` everywhere: store links and localized names.
  
  `localizeStoreUrl()` and `storeLinks({ locale })` give Epic's `es-MX` pages to `es-419`, `es-US` and Paraguay, which got Spain's, and Spain's pages to the Canary Islands, Ceuta and Melilla and Equatorial Guinea, which got `es-MX`. `localizedName()` picks a "Latin America title" before a "Spanish title" for `es-MX`, `es-AR`, `es-US` and the other locales of Latin American Spanish, as it did for `es-419`.
- 53a749a: The docs say what `localization(game, locale)` returns: the game's row for the locale, or `null`.
  
  It is the `game_localizations` row, as selected, without the fallbacks of `localizedName()`. They said it returned `{ name, source, language, variant }`, as `localizedName()` does.
- 53a749a: The helpers of `igdb-kit/game` take one row, and no longer compile with an array.
  
  They read an array as a row without the fields: `playtimes(byGame.get(1942))` with the rows `findByGames()` or a view's `with` give for a game returned `null`, and `gameKind(games)` with a list of games `"other"`.
  
  Breaking changes, in types only:
  
  - A helper called with an array, and `Requires<T, P>` with an array `T`, no longer compile. Pass one row: `playtimes(byGame.get(1942)?.[0])`.
- 53a749a: `playtimes(row)` in `igdb-kit/game` returns the three play times of a game at once.
  
  They are the averages of a `game_time_to_beats` row, `{ hastily, normally, completely, count }`, for a game page that shows the main story, with extras and 100% times side by side. A time IGDB has not filled in (missing or 0) is `null`, and a row without any time gives `null`, as with `timeToBeat()`.
- 777b766: `popular()` and `weightedPopular()` take `incomplete: "throw"`, and read the pages past `maxRows`.
  
  `"throw"` throws a `QueryError` when reading stopped at `maxRows` before the page was complete, instead of returning a shorter list, or for `weightedPopular()` a top that a game not read could still enter. For `popular()`, this only happens when the `where` matches more than 10,000 games, and the message says how many games were found. `weightedPopular()` can also stop at `maxRows` without a `where`, when a game ranks high in several types without leading any of them, and the message says how many rows of each type were read. The default, `"partial"`, still returns the best found.
  
  A page deeper than `maxRows`, such as `igdb.games.limit(20).offset(5000).popular(type)`, came back empty: the rows up to the page are now read.
  
  Breaking changes:
  
  - `popular()` took any `maxRows`; it now throws a `QueryError` unless `maxRows` is a positive integer, as `weightedPopular()` does. `maxRows: Infinity`, which read until the page was complete, becomes a number above the rows of the type, such as `1_000_000`. `0`, a negative number or `NaN` returned an empty list.
- 777b766: `igdb.raw(path, body, { withCount: true })` returns `{ data, total }`.
  
  `total` is IGDB's `x-count` header (`null` when IGDB sends none, as for a count), which `raw()` dropped: the matches of a hand-written query whatever its `limit`, without a second request to `/count`. Without the option, `raw()` still returns the data alone.
- bdd92a5: `formatReleaseDate()` takes a stored date, `{ date, precision }`, and always writes in the Gregorian calendar.
  
  `date` is a `Date`, a `"YYYY-MM-DD"` or ISO string, or Unix seconds, such as IGDB's `release_dates.date`. `start` takes them too, so a `releaseDate()` result that went through JSON works. The year and quarter are read from the date when they are missing, where a quarter came out as "Q1 undefined" without them, and as Q1 with `quarter: null`. A locale with an underscore, such as `"pt_BR"`, no longer throws a `RangeError` for a day, month or year.
  
  Behavior change: dates are written in the Gregorian calendar, as IGDB's are, whatever the locale's calendar. A Thai page shows "19 พ.ย. 2026" next to "Q4 2026", where days, months and years showed the Buddhist year 2569, and a Persian page shows 2026, where a year-precision release of 2026 came out as 1404.
- 777b766: `searchAll()` takes `where: { game: (g) => ... }`, with the typed builder of `where()`.
  
  It filters game hits, on paths relative to the game: `where: { game: (g) => g.platforms.named("Switch") }`. The filter applies to the alternative and localized titles too, and names are looked up as in `where()`.
- 0c5b22b: `parseStoreUrl(url)` reads a store address into an id, and `externalIds()` gives a `storeId` in the same form.
  
  - `parseStoreUrl(url)` in `igdb-kit/game` reads a store or igdb.com address, pasted or stored, into `{ store, kind, id }`: `{ store: "steam", kind: "app", id: "292030" }`, `{ store: "playstation", kind: "concept", id: "204794" }`, `{ store: "igdb", kind: "slug", id: "the-witcher-3-wild-hunt" }`. Every address of one product gives the same id (locale, slug, case), and the `https://` can be left out, as it can now for `storeOf()`. It reads the addresses with the same patterns as `storeLinks()`.
  - `externalIds()` gives each id a `storeId` in the same form: a Steam app, a GOG product, a Microsoft Store product in capitals, an Xbox 360 Marketplace uuid in lower case, whether IGDB writes it under `XboxMarketplace` or under `Microsoft` after `"xbox360"`, an Epic id, or a PlayStation Store concept. `uid` stays as IGDB writes it, for `findByExternalIds()`.
  - The docs say that `externalId(game, ExternalGameSource.Microsoft)` can return an Xbox 360 id (`"xbox360…"`, 7% of the Microsoft ids) before the Microsoft Store id, and that `storeLinks()` leaves out the closed Xbox 360 Marketplace and keeps Kartridge and Utomik links. `storeOf()` is now documented.
- 777b766: A `PayloadTooLargeError` says which `limit` should pass, as `suggestedLimit`.
  
  When IGDB refuses a query's response as above 10 MB, it is worked out from what a row of the selection weighed in earlier responses, with some margin, or half the refused limit before any. A single row too heavy is told to select fewer fields, and so is `searchAll()` when it ranks, since its `limit` does not set the size of the pages it reads. igdb-kit already split its own pages; a query with its own `limit` only got IGDB's message.
- 097ef16: `formatPlaytime()`, `eventTime()` and the helpers that name a region, a country or a language accept `"pt_BR"`.
  
  `releaseRegionName()`, `countryName()` and `languageName()` too take a locale with an underscore, as the `Locale` type says and as `resolveLocale()` and `igdb-kit/i18n` already did: they threw a `RangeError`, returned null or fell back to English. `languageName("zh_TW", locale)` names Traditional Chinese, as `"zh-TW"` does. IGDB's locales are read in any case: `languageName("es-mx", locale)` names Latin American Spanish and `"zh-cn"` Simplified Chinese, as `"es-MX"` and `"zh-CN"` do, rather than Mexican Spanish and Chinese (China).
- 777b766: Views gain `iterate()`, which reads every matching game with its linked rows.
  
  They come in id order: a page of games, sized as `Query.iterate()` sizes them (`pageSize`, 1 to 500), then the linked rows of the whole page at once.

### Patch Changes

- 777b766: `findByGames()`, `findBy()` and views save a round trip when a list of ids has more rows than a page.
  
  The count that splits the ids comes from IGDB's `x-count` header when the first page went out alone, instead of a count request sent after it. A first page packed into a multiquery is still counted with a request.
- 777b766: `findByGames()`, `findBy()` and views follow a `sort()` on a field they do not select.
  
  They ignored it: each id's rows stayed in id order, so `limit()` kept the wrong ones, and `igdb.release_dates.select("human").sort("date").limit(1)` gave any release date of a game rather than the first. The sort field is now requested, used to sort, and left out of the rows. The same goes for the field pointing to the games when `exclude()` leaves it out of a `*` selection, which left every list empty.
- d0a7fba: `redisTokenStore()` and `redisCache()` accept a client that parses JSON replies, as Upstash's does.
  
  They read the token it gave back as an object as missing, so every request asked Twitch for a new token, and they never found a cached response. `sync({ since })` accepts an undefined `since` under `exactOptionalPropertyTypes`, for a first copy. The docs show token and cache stores for serverless functions (Upstash, Cloudflare Workers KV), and how to keep a local copy current: the 23 tables without `updated_at`, the rows that only point to games and need `removed()`, a margin on `since`, resuming a copy partway through a table and the `since` that follows it, and the display helpers on stored rows.
- 777b766: `where()` with a string compiles on a query typed over several endpoints, such as `igdb[name]` in a loop.
  
  In a loop that copies tables, TypeScript stopped with "Expression produces a union type that is too complex to represent" and only a cast got through. The typed builder still needs one endpoint. `docs/local-copy.md` shows such a loop, and how to narrow the names for `since`.

## 0.7.1

### Patch Changes

- 4421017: Fixes for clients behind `igdbProxy`, and for queries outside your API tier.
  
  - When IGDB or Twitch refuses the proxy's own credentials, the browser client throws an `AuthError` at once. The proxy still answers 502, now with `"error": "proxy_credentials"` in its JSON body so that the client does not retry it: the client retried it for `retryTimeoutMs`, with one Twitch token request per retry, then threw a `NetworkError`.
  - A browser client works behind `igdbProxy({ multiquery: false })`. `batch()`, views, `family()`, `series()`, `catalog()`, `match()` and `removed()` failed with a 403 `QueryError` ("Multiqueries are not allowed"), even with `autoBatch: false`, and so did queries started together. The client now sends its queries one by one after the first refused multiquery, and the new `multiquery: false` option of `createIGDB()` does so from the start.
  - A `TierError` on a multiquery, such as one with a `content_safety_*` query on an account whose tier does not include them, splits the batch as an invalid query does, so only that query fails. It failed every query of the batch, with an error naming the multiquery instead of the endpoint.
- 4421017: A slow answer no longer stops a long read such as `sync()`.
  
  - The retry budget, `retryTimeoutMs` (30 s), starts at a request's first failure, and time waiting for a request slot does not count. It used to start before the request queued, so an attempt that hit the attempt timeout, as long as the budget, was never retried, and a request that had waited 30 s behind others failed on its first 429 or 503.
  - `attemptTimeoutMs` defaults to 45 s instead of 30 s: IGDB gives up after 29 s, and the rest leaves time to download a large response. An attempt that gets no answer in time is retried; once the retries run out, the request throws a `NetworkError` whose new `timedOut` field is true.
  - `findByIds()`, `findBy()`, `findByGames()`, `iterate()` and `sync()` read a page of 100 rows or more (100 ids for `findBy()` and `findByGames()`) that gets no answer in time again in halves, as they do a page IGDB gives up building after 29 s (504 "Endpoint request timed out"). Such a page is sent once instead of being retried until the budget ran out, and the halves of `findByIds()`, `findBy()`, `findByGames()` and `sync()` are sent alone instead of in one multiquery that made the same request again. When the first page of `sync()` timed out, the count sent with it failed the sync; it is now sent again alone. Once a page of `sync()` is halved, the pages it then reads with an id cursor, such as with `cursorThreshold`, are no larger either, instead of asking for 500 rows again.
  
  Behavior change: a request that gets no answer takes longer to reject, from 30 s at most to its time in the queue, then its first attempt and a retry, about 90 s; a page of 500 rows rejects once its halves of 250, 125 and 63 rows have timed out too, about 4 minutes. Pass `signal: AbortSignal.timeout(ms)` to cap it. `hooks.onRetry` and `hooks.onRequest` report fewer tries for a page that IGDB gives up on or that gets no answer in time, since it is read in halves instead of retried.
- 4421017: An aborted query, a slow Twitch or a broken cache no longer leaves requests running or pending.
  
  - Aborting a query cancels its HTTP request and stops its retries, and takes it out of the rate limiter's queue if it is still waiting; until now the caller stopped waiting, but the request was still sent and retried. A request that identical queries share is cancelled once all of them are aborted, and a multiquery once none of its queries is wanted.
  - A request waits for its Twitch token before it takes a request slot, and each try of the token request gives up after 10 s, 4 tries at most: a token request that got no answer used to hang every query, holding every slot. After 4 failed tries the request is retried for `retryTimeoutMs`, as it already was after network errors, and now after 5xx answers too, then rejects with a `NetworkError`; so is a request whose token renewal after a 401 fails, which failed at once. An error of the token request now carries the `endpoint` and `query` of the request that waited for it, and one from a Twitch that cannot be reached says `Could not obtain a Twitch token: fetch failed` instead of `Request to games failed: fetch failed`. `hooks.onRequest` no longer reports with status 0 a try whose token could not be had, since nothing was sent to IGDB; `hooks.onRetry` still reports the retries.
  - A renewal of the token ahead of its expiry that fails is tried again after 1 minute, then 2, 4 and so on up to 30, instead of with every request, and `hooks.onRetry` reports it with the path `oauth2/token`. An error thrown by `hooks.onTokenRefresh` is ignored, as one thrown by `hooks.onRequest` is: it made the request that renewed the token retry.
  - A cache store never fails or holds back a query: a read that fails, throws, takes more than a second or returns something that is not a response counts as a miss, the request's `signal` stops it, and the query does not wait for the write. A read or a write that never ended used to leave the query pending, and an unreadable value made it fail.
  - A multiquery answered 200 with something else than its blocks, such as a proxy's JSON error, rejects its queries with an `IGDBError`. They stayed pending, along with every identical query after them, and the error went unhandled, which stops Node.

## 0.7.0

### Minor Changes

- 42f5a14: Tighter types for `igdb-kit/i18n` and locales: `label()` returns a `string` for a known id.
  
  - `label()` and `description()` return a `string` for a known id, such as `Genre.RolePlayingRPG`, since English has a label for each; any other number or a row still returns `string | null`.
  - `entries("genres", locale)` returns the ids of genres instead of `number`.
  - The age rating content descriptors and their types get named ids, `AgeRatingContentDescriptionV2` (`PEGI_Fear`, `ESRB_BloodAndGore`) and `AgeRatingContentDescriptionType`, so labels and dictionaries check their ids too.
  - A new `Locale` type, used by every function that takes a locale: editors suggest the locales of IGDB's languages (`LanguageLocale`) and their language codes, and any string is still accepted.
  
  Breaking changes, in types only:
  
  - A list from `entries()` only takes that table's ids: to add an option such as "All" with id 0, type it as `LabelEntry[]`.
  - A `LabelDictionary` only takes known ids for the age rating descriptors and their types, as it already did for the other tables.
  - An object that implements `Labels` must return a `string` for a known id.

## 0.6.1

### Patch Changes

- 8fa8edf: The README is a short overview, with the detailed documentation in `docs/`.
  
  The guides are [on GitHub](https://github.com/7IBO/igdb-kit/tree/main/packages/igdb-kit/docs). `popularitySnapshot()` documents that a type IGDB returns no rows for is left out.

## 0.6.0

### Minor Changes

- a093c45: `igdb.games.match({ name, platforms, year })` finds the game behind a store title, with a score.
  
  It is for titles without a store id IGDB knows (PlayStation, Xbox): it looks in names, alternative names and localized titles, ignores trademark signs, punctuation, accents and case, reads "VII" as "7", also tries the title without its edition or platform label, and returns candidates best first, each with a score from 0 to 1 and the title that matched. `platforms` takes ids or names ("PS5").
- 8fd4fad: Helpers in `igdb-kit/game` for related games, franchises, external ids, videos, images and console versions.
  
  They group and link what a game's fields hold, with no request: `relatedGames()` and `relatedGameFields()` (parent, DLCs, expansions, remakes, remasters, ports, forks, bundles), `groupByParent()` (editions and ports under their original, with the missing parents to load), `franchisesOf()`, `externalIds()` and `externalId()` (store and service ids, several per source), `websiteLinks()` (by kind), `videoLinks()` (YouTube links, embed and thumbnail, with the kind of video), `bestImage()` (cover, artwork or screenshot, with its size) and `platformVersions()` (a console's versions with their regional dates). `imageSrcSet()` in `igdb-kit` gives a 1x and 2x `srcset`.
- e10172a: Queries in the user's language: `g.supportsLanguage()`, and a `searchAll()` that finds localized titles.
  
  - `g.supportsLanguage(language, kind?)`, a named filter on `games`: `g.supportsLanguage("fr-FR", "audio")` keeps the games with a French voice-over. It takes `Language` ids or a locale, whose IGDB languages it uses (`"en-GB"`: English (UK) or English), and one kind of support matched on the same `language_supports` row.
  - `searchAll()` finds games by their alternative and localized titles, which IGDB's search index misses: "Wiedźmin 3", "ウィッチャー", "Pokémon Épée", "Layton und das geheimnisvolle Dorf" (56 of 67 localized titles found, against 26). They rank after every name match, with `matched: "alternative_name"` and the title in `alternative_name`. The new `alternativeTitles` option (`"auto"` by default) sends one more request, a multiquery, alongside the search for a term in another script than Latin, or after it when fewer than `limit` hits match by name; `false` turns it off.
- fe1cc84: Locale helpers in `igdb-kit/game`, and a `localizedName()` that finds more names and fewer wrong ones.
  
  - `resolveLocale(locale)` says what a locale picks in IGDB: its release region, its game localizations, its age rating organizations (USK then PEGI and ESRB in Germany, CERO then ESRB and PEGI in Japan…) and its IGDB languages, best first (`en-GB`: English (UK) then English). A locale without a country takes its likely one: `"fr"` is France, `"en"` the US, `"zh"` China.
  - `parseAlternativeName(comment)` reads IGDB's 739 free-text comments of `alternative_names` ("Japanese title - romanization", "Brazilian title", "Korean Acroynm", "UK title", "Steam title") into a `kind`, a BCP 47 `language` and a `variant`. `alternativeTitles(game)` returns a game's alternative names read this way, without the executable file names.
  - `localizedCover(game, locale)` returns the Japanese, Korean or European box art of a game's localizations, else its `cover`.
  
  `localizedName()` finds more names and fewer wrong ones:
  
  - It reads comments with `parseAlternativeName()`: Brazilian, Taiwanese, "Chinese Simplified" or "Korean title - translated" names are found, and a market's title is used in that market ("North American title" in the US and Canada, "UK title" in the UK).
  - It checks the script of the name for Japanese, Chinese, Korean, Russian and the other languages not written in Latin letters: a romanization labeled "Japanese title" or pinyin labeled "Chinese title - simplified" no longer wins over the game's name. A name marked "original" is still trusted.
  - Unofficial titles are skipped, and translations unless they are in the language's own script.
  - The result has the `language` and `variant` of the name.
  
  Behavior change: `releaseDate()` and `releasesByPlatform()` pick a region for a `locale` without a country, from its likely country (`"fr"`: Europe, `"ja"`: Japan), where they requested none before.
- 807e84e: Localized display helpers in `igdb-kit/game`: dates, countries, languages, event times and store links.
  
  - `formatReleaseDate(release, { locale })` writes a release date in the user's language from its precision: "19 nov. 2026", "nov. 2026", "T4 2026", "2026", "À déterminer". It takes the result of `releaseDate()` or a calendar release of `releases()`. Quarters and TBD come from a table of 13 languages, with English otherwise unless `labels` gives them.
  - `regionalReleases(game, { platform })` returns one release per region, earliest first, for games whose date changes with the region.
  - `releaseRegionName(id, locale)`, `countryName(code, locale)` and `languageName(language, locale)` name release regions, countries (IGDB's numeric codes, such as `companies.country`) and IGDB languages (`Language.ChineseSimplified` is "Simplified Chinese", "Spanish (Mexico)" is Latin American Spanish) with `Intl`.
  - `eventTime(event, { locale, timeZone })` turns IGDB's time zone abbreviations (`PST`, `JST`, `CET`), which Bun rejects, into IANA zones, and writes the event's start in the user's zone.
  - `languages(game, { locale })` lists the user's languages first, and `supportsLanguage(game, locale)` says whether a game has audio, subtitles and interface in the user's language (`null` when IGDB does not know).
  - `ageRating(game, { locale })` takes the country's organization, then ESRB and PEGI.
  - `storeLinks(game, { locale })` and `localizeStoreUrl(url, locale)` give PlayStation, Xbox, Epic and GOG pages in the user's language, and `storeLinks` leaves out Amazon products sold in other countries. Amazon products sold in India now get a built URL.
- e190496: New filters: `named()`, `mainGames()`, `playableTogether()`, and an `eq()` that ignores case.
  
  `named()` on any relation to a table with names (`g.platforms.named("PS5", "Switch")`, `g.genres.named("RPG")`, `g.franchises.named("The Witcher")`), looked up before the query is sent and replaced by ids; `g.mainGames()`, full games as a catalog lists them, with `includeUndated`, `includeAdult`, `includeEditions` and `requireCover`; `g.playableTogether({ platform, players, mode, coop })` on one `multiplayer_modes` row; and `eq(text, { caseSensitive: false })`.
- eba47ed: Related games by query: `igdb.games.family()`, `series()` and `catalog()`, and `findBy()` on every endpoint.
  
  `igdb.games.family(id)` reads a game's editions, children (DLCs, expansions, mods, episodes, seasons, packs, updates, remakes, ports...), the bundles that contain it, a bundle's contents and its series in one multiquery; `igdb.games.series(collectionId, { subseries, spinoffs })` lists a series in release order; `igdb.games.catalog(companyId, { roles, includeSubsidiaries })` lists a company's games with their roles. `findBy(field, ids)` groups rows by any relation on every endpoint (`igdb.games.findBy("version_parent", ids)`), and `linkedBy(field)` links a `games` query to a view by `version_parent`, `parent_game` or `bundles`.
- ade123a: The names and forms deprecated in 0.5.0 are removed.
  
  Breaking changes:
  
  - Request options go to the task's `execute()` only: `findByIds(ids).execute({ signal })`. They are no longer accepted as the last argument of `findByIds()`, `findByGames()`, `findByExternalIds()`, `igdb.expand()` and a view's `findById()`, `findByIds()` and `first()`, nor among the options of `popular()`, `weightedPopular()`, `releases()` and `searchAll()`.
  - `popular()` and `weightedPopular()` take their page from the query only: `igdb.games.limit(20).popular(type)`; their `limit` option is removed.
  - `byGame()` is removed: use `findByGames()`.
  - `searchAll({ editions })` is removed: use `includeEditions`.
  - `popularitySnapshot({ top })` is removed: use `limit`.
  - `SEARCH_GAME_TYPES` is removed: use `MAIN_GAME_TYPES`.
  - `g.releasedIn()` loses `platform`, `region`, `worldwide` and `includeCancelled`: use `platforms`, `regions`, `includeWorldwide`, and `statuses` to keep cancelled or offline release dates.
  - `timeToBeat(row, kinds)` is removed: use `timeToBeat(row, { prefer: kinds })`.
  - `releaseDate()` loses `date` and `statusId` (use `start` and `status`), and `statuses` takes `ReleaseDateStatus` ids only; the `ReleaseStatus` type is removed.
  
  `g.playableTogether()`, new in this version, takes `platforms` like the other filters.
- e4bec4b: `removed(ids)` lists the stored ids IGDB no longer has, and `igdb-kit/schema` describes every field.
  
  `removed()`, on every endpoint, gives each id with the reason and the replacement of a duplicate from IGDB's reports, for local copies kept by `sync()` or webhooks. New `igdb-kit/schema` entry: `endpointSchema(endpoint)` describes every field (type, target endpoint, enum values, description, deprecation) and the fields that point to the endpoint, and `jsonSchema(endpoint)` gives the JSON Schema of a row.
- 5150168: `hooks.onRequest` reports every request, for logs and metrics.
  
  It receives `path`, `status`, `durationMs`, `bytes`, `attempt`, `blocks` and `cached`. `iterate()` and `sync()` throw on a `sort()` other than the id, which they used to drop. A second client with the same client id and other limiter options gets a console warning instead of silently sharing the first limiter. `expand()` rejects keys that hold values (`tags`, `hypes`). `GameVersionFeatureCategoryEnum` and `GameVersionFeatureValueIncludedFeatureEnum` are no longer marked deprecated.
- 444feb0: `igdb-kit/i18n`: IGDB's genres, platform types, statuses and other labels in nine languages.
  
  `createLabels([fr, ja])` returns `label(table, id or row, locale)`, `description()` and `entries()` for 27 tables (genres, themes, game modes, player perspectives, game types and statuses, release statuses and regions, website and popularity types, company sizes and types, image and artwork types, collection types…) and the 97 age rating content descriptors. English is built in, with IGDB's slips fixed (`Operating_system`, `Postitive Reviews`, lowercase regions); French, German, Spanish, Brazilian Portuguese, Polish, Russian, Japanese and Simplified Chinese are entry points of their own (`igdb-kit/i18n/fr`, `igdb-kit/i18n/pt-BR`, `igdb-kit/i18n/zh-CN`…), so an app ships only the languages it imports. A locale reads the dictionaries of its language and script, its country's first, then English. A row added to IGDB after this version keeps its own English label, and a `LabelDictionary` of your own adds a language or changes some labels.

## 0.5.0

### Minor Changes

- 55bf8ca: Dates are taken the same way everywhere: a `Date`, a text or Unix seconds.
  
  The `DateInput` type (a `Date`, a `"YYYY-MM-DD"` or ISO string, or Unix seconds) holds in `where` on every timestamp field, `releasedIn()`, `releases()`, `sync({ since })` and `toUnix()`. A number in milliseconds, such as `Date.now()`, throws a `QueryError` instead of silently matching nothing. Timestamp filters gain `between(from, to)`, on or after `from` and before `to`.
  
  `popular()` and `weightedPopular()` take their page from the query, like any other read: `igdb.games.limit(20).offset(20).popular(type)`. The `limit` option still works and is deprecated. `releases()` pages its entries with the query's `limit` and `offset` when they are set.
  
  Breaking changes:
  
  - `sync({ since })` took a number of milliseconds; it now takes Unix seconds, like IGDB's `updated_at`, and throws on milliseconds. A `Date` works in both versions.
  - `popular()`, `weightedPopular()` and `releases()` ignored the query's `limit`, `offset` and `sort`. The first two now return the query's `limit` games (10 by default) from its `offset`, `releases()` applies them when set, and a `sort()` throws, since these methods set the order.
- 01ece5b: Each endpoint only has the methods that work on it, and queries behave like promises.
  
  `igdb.games` is a `GamesQuery`, with `popular()`, `weightedPopular()`, `releases()` and `findByExternalIds()`; the 24 endpoints whose rows point to games are `GameLinkedQuery`s, with `findByGames()`; the others are plain `Query`s. Autocompletion no longer offers `igdb.platforms.popular()`, which only threw. `QueryOf<N>` names the query type of an endpoint, and `select()`, `where()` and the other builder methods keep it.
  
  Queries behave like promises: `catch()` and `finally()` run them, as `then()` does.
  
  Views gain `count()` and `withCount()`. Their `findById()`, `findByIds()` and `first()` send nothing before they are awaited: they return a `Task`, whose `execute()` takes the request options (`signal`, `priority`). Passing the options as their last argument still works and is deprecated.
  
  Breaking changes:
  
  - The methods of games and of the endpoints that point to games are gone from the other endpoints, in the types and at runtime; calling them there only threw. Code that types a query as `Query<"games">` and calls `popular()` on it should use `GamesQuery` or `QueryOf<"games">`.
  - A view's `findById()`, `findByIds()` and `first()` start their requests when awaited, not when called.
- 1cd8bc1: Names follow one set of conventions. The old names keep working for one minor version.
  
  The conventions are in the README, and the old names are marked deprecated:
  
  - `findByGames()` replaces `byGame()`, next to `findById()`, `findByIds()` and `findByExternalIds()`.
  - `searchAll({ includeEditions })` replaces `editions`.
  - `popularitySnapshot({ limit })` replaces `top`, still counted per metric.
  - `MAIN_GAME_TYPES` replaces `SEARCH_GAME_TYPES`, and fits a filter: `g.game_type.in(...MAIN_GAME_TYPES)`.
  
  Options that filter on ids take one id as well as a list: `searchAll({ gameTypes })`, `popularitySnapshot({ types })` and `releaseDate({ statuses })`.
- 7cf467e: The methods that take several requests return a `Task`, which starts when it is awaited.
  
  They wait like queries: `findByIds()`, `findByGames()` (and `byGame()`), `findByExternalIds()`, `popular()`, `weightedPopular()`, `releases()`, `igdb.searchAll()` and `igdb.expand()` return a `Task`, typed as a promise of their result. `igdb.batch()` takes tasks and views along with queries, and the first requests of everything in it share one multiquery. Request options (`signal`, `priority`, `batch`) go to the task's `execute()`: `igdb.games.popular(type).execute({ signal })`. Passing them as the last argument (`findByIds(ids, { signal })`) or among the method's options (`popular(type, { signal })`) still works and is deprecated.
  
  Breaking changes:
  
  - These methods start their requests when the task is awaited, not when they are called. A task sends them once however many times it is awaited, and `execute()` sends them again: call `execute()` to start one at once.
  - A task is not a `Promise` instance, although its type is assignable to `Promise`: `instanceof Promise` is false, and Bun's `expect(…).rejects` needs the real promise that `execute()` returns.
- 447853d: Release dates share one vocabulary, and a missing value in `igdb-kit/game` is `null`.
  
  `g.releasedIn()` takes the options of `releases()` (the `ReleaseFilter` type): `platforms` and `regions` (one id or several), `includeWorldwide`, `statuses` (`ReleaseDateStatus` ids, `null` for "no status"), `from` and `to`. Its `platform`, `region`, `worldwide` and `includeCancelled` options still work and are deprecated. `releases()` takes a single id as well as a list. A calendar release and `releaseDate()` now return the same fields, worked out by one module: `precision`, `start`, `end`, `year`, `quarter`, `month`, `day`, `human`, `platform`, `region` and `status`. `releaseDate()` gains `locale`, which picks the region from the user's country (`fr-FR`: Europe, `en-US`: North America). `timeToBeat(row, { prefer })` replaces `timeToBeat(row, prefer)`, which still works and is deprecated.
  
  `igdb-kit/game` follows the conventions of the rest of the library: a missing value is `null`, never `undefined`, so results survive `JSON.stringify` and Next.js props, and references are ids.
  
  Breaking changes:
  
  - `releaseDate()`: `status` is the `ReleaseDateStatus` id, `null` without one, instead of a name. `statuses` takes ids; the names still work and are deprecated. `date` and `statusId` are deprecated: use `start` and `status`.
  - `null` instead of `undefined` in `releaseDate()`, `ageRating()` (`label`, `minimumAge`, `synopsis`), `languages()`, `multiplayer()`, `parentGame()` (`title`), `timeToBeat()` (`count`), `formatPlaytime()`, `localization()`, `storeOf()`, `storeLinks()` (`trusted`, `platform`, `countries`) and `artworkType()`.
  - `StoreLink.format` is the `GameReleaseFormat` id instead of `"digital"` or `"physical"`.

## 0.4.1

### Patch Changes

- e65c4c3: `artworks.artwork_type` is back in the types, and `artworkType()` reads the type of an artwork from both fields.
  
  It is accepted in queries too, marked deprecated. IGDB replaced it with `image_type` but fills `image_type` on 51% of artworks and `artwork_type` on 99.5%, so following the error igdb-kit threw lost the type of half the artworks. The new `artworkType()` returns an artwork's `ImageType`: its `image_type`, else its `artwork_type` converted, since the two tables number some types differently (8 is "Infographic" in `artwork_types` and "Main cover" in `image_types`, 9 and 10 are swapped, 12 to 15 are one apart). `ArtworkType` holds the ids of `artwork_types`.
- 7b5d36e: Automatic batching keeps each multiquery body under IGDB's 32,000-byte limit.
  
  A batch of long queries, such as `findByIds()` of 6,000 ids, was sent whole, refused with a 413 and only then split, which cost a request. Through `proxyUrl`, bodies stay under 16 KB, the default `maxBodyBytes` of `igdbProxy`; the new `maxBodyBytes` client option sets another limit.
- 73cfcd4: `memoryCache()`, the default cache, keeps 50 MB of responses at most (`maxBytes`).
  
  The least recently used go first, and it does not keep a response above a quarter of that. It only counted responses (1,000), so caching every query (`cacheTtlMs`) while reading pages of several MB could hold gigabytes.
- 7b5d36e: `findByIds()`, `iterate()`, `sync()` and `byGame()` size their pages by weight, near 4 MB.
  
  They aim at `maxBatchBytes`: 500 rows of a light selection, fewer of a heavy one. 500 popular games with their media, companies and release dates expanded made pages of 8.8 to 9.7 MB, next to IGDB's 10 MB cap; they are now read in pages of about 4 MB. A page IGDB still refuses, with a 413 above 10 MB or a 504 when it gives up building it after 29 seconds, is read again in halves instead of failing. Response sizes are measured in bytes rather than characters, and `iterate()` throws a `QueryError` for a `pageSize` outside 1 to 500.
- 9259b8a: `popular()` and `weightedPopular()` give the exact ranking when a `where` matches few games.
  
  They read popularity rows in value order until enough games passed the filter, and gave up after `maxRows` with a partial list when those games are rarely popular: the 20 most visited games released only on Switch 2 came back as 14 games after 20 requests. The games a `where` matches are now counted along with the first page (the first round for `weightedPopular()`); when it falls short and they are at most 10,000, their own rows are read instead, which gives all 20 in 4 requests. Equal values are ranked by id, and `weightedPopular()` reads the top value of negatively weighted types with its first round instead of before it.
- 9259b8a: `popularitySnapshot()` reads every row in 40 seconds instead of 103.
  
  Without `top`, it reads about 700,000 of them in 145 requests instead of 305. The types are counted, then each type's pages are read in id order with offsets, all requested at once, two types at a time; the cursor of the largest type no longer sets the pace. Every type was held until the end; three are held at most.
- 2681de8: `sync()` takes far fewer requests: 8 instead of 87 for a day of changed games.
  
  It holds wherever the matching ids lie. The first page goes out with the count; the other pages are requested in parallel, packed into multiqueries, each asking for the matches after a row already read and skipping those the pages in between hold, so every page comes back full. A day of changes on `games` (about 33,000) takes 8 requests and 3 seconds instead of 87 and 22, all 73,000 companies with `*` 26 requests instead of 90, and the 133,000 rows of one popularity type, crowded into a few stretches of ids, 28 requests and 7 seconds. Matches added or removed during the sync shift the pages: repeated rows are dropped and rows a page skipped past are read again, so none is missed. Sets of up to 5,000 matches, read one page after another until now, are read the same way (`cursorThreshold` defaults to 0). At most `concurrency` pages and about 64 MB are requested or waiting at once, where 40 pages of heavy rows could hold several hundred MB.

## 0.4.0

### Minor Changes

- b253bfa: `developedBy()` and `publishedBy()` also take company names: `g.developedBy("CD Projekt RED")`.
  
  A name is matched in full, ignoring case. The names are looked up in `companies` first (cached for a day) and the query filters on their ids, which IGDB answers in well under a second instead of 10 to 25. A name that matches no company throws a `NotFoundError` with the companies that contain it in `suggestions`.

### Patch Changes

- 8cecbf7: A `PayloadTooLargeError` says whether the request body or the response is too large.
  
  Queries are checked against IGDB's real body limit, 32,000 bytes rather than 32,768. Network and rate limit errors now carry their `endpoint` like the others, and a response that is not JSON (a `proxyUrl` answering with an HTML page) throws an `IGDBError` instead of a `SyntaxError`.
- f2a1209: The package now ships its `CHANGELOG.md`, and every version gets a GitHub release with the same notes.
- 8cecbf7: `findById()`, `findByIdOrThrow()` and `findByIds()` ignore the query's `offset` and `sort`.
  
  `igdb.games.offset(10).findById(1942)` returned null. `expand()`, which looks entities up with `findByIds()`, gets the fix too.
- 8cecbf7: `byGame()`, views and `searchAll()` no longer lose data when the same call runs twice at once.
  
  They modified the rows of the response, which the identical call in flight shares: the second call then found no links (`byGame()`, a view's `findById()`) or ranked games without their ratings (`searchAll()`).
- 8cecbf7: `webhookHandler` and `igdbProxy` check who is calling before they read the body.
  
  `webhookHandler` checks the `X-Secret` header before reading the body, and stops reading past `maxBodyBytes` (a new option, 1 MB by default) to answer 413. `igdbProxy` calls `authorize` before reading the body, and answers 413 instead of 400 as soon as a body passes its `maxBodyBytes`; the browser client splits its batch on it.

## 0.3.0

### Minor Changes

- e5c4aa4: New `igdb-kit/game`: helpers that turn a selected game into what a page shows, with no request.
  
  `releaseDate()` picks the date to show by region, platform and status with its precision (day, month, quarter, year, TBD); `companies()`, `storeLinks()`, `ageRating()`, `localizedName()`, `languages()`, `multiplayer()`, `parentGame()`, `timeToBeat()` and `formatPlaytime()` cover the other fields. Each helper requires the fields it reads at compile time and keeps unknown data apart from "no".
- d368867: Data linked across endpoints: `byGame()`, `igdb.defineView()` and `igdb.expand()`.
  
  `byGame()` fetches the rows that point to a list of games (time to beat, characters, release dates, websites, popularity…), grouped by game id, past 500 rows and batched. `igdb.defineView()` attaches them to games under typed keys, in one multiquery for a single game. `igdb.expand()` replaces ids with entities in one batched call, and keeps small reference tables such as platforms and genres in the cache. `defineSelection()` and `ResultOf<>` name and type a reusable set of fields.
- 31059f3: `weightedPopular()`, `igdb.popularitySnapshot()` and `releases()`, a release calendar.
  
  `weightedPopular()` ranks games by several PopScore metrics at once, each scaled to its top value, with `null` for a game the metric does not track. `igdb.popularitySnapshot()` returns ranked popularity rows to store, since IGDB keeps no history. `releases()` has one entry per game, each date labeled by its precision (day, month, quarter, year or TBD), statuses and regions handled, and windows in UTC days. Also adds the `ReleaseDateStatus` constants.
- e659640: `searchAll()` searches every kind at once, `exclude()` leaves fields out, and `where` filters by studio and release.
  
  `searchAll()` searches games, characters, collections, platforms and themes at once and returns typed hits narrowed by kind, with mods and editions left out and a ranking by name match (IGDB returns the newest entries first). `exclude()` leaves selected fields out of the response and its type, nested ones included. On `games`, `where` gains `developedBy()`, `publishedBy()` and `releasedIn()`, which rely on IGDB matching every condition on one array of relations against the same entry. New reference constants: `ReleaseDateStatus`, `Region`, `Language`, `AgeRatingCategory` (`PEGI_18`, `ESRB_M`…), `CompanyStatus`, `CompanySize`, `CompanyType`, `NetworkType`, `CollectionType`, `CollectionMembershipType`, `CollectionRelationType`, `PlatformFamily` and `ImageType`.

### Patch Changes

- fc5a47f: `notAll()` throws a `QueryError`, and `sort()` only takes fields of the queried endpoint.
  
  Both were found by sending every operator to the real API. `notAll()` now throws a `QueryError` (IGDB has no such operator; its documented `= ![...]` is a syntax error), and `sort()` only takes fields of the queried endpoint, since IGDB silently ignores a sort on a relation's field such as `cover.width`. The `search` endpoint, which searches games, characters, companies and alternative names at once, now accepts `search()`.

## 0.2.0

### Minor Changes

- 3d0c48d: A response cache, and `igdb-kit/redis` to share the token, the rate limit and the cache across processes.
  
  The cache is set by `query.cache(ttlMs)` or by the `cache` and `cacheTtlMs` client options. `redisTokenStore`, `redisLimiter` and `redisCache` work with ioredis, node-redis or Bun's Redis client.
- 2028ea9: Timestamp fields accept a `Date` in `where`, and `toDate()` and `toUnix()` convert one.
  
  `first_release_date`, `release_dates.date`, `updated_at` and the others are sent in the Unix seconds IGDB expects.
- cfc6e62: `games.findByExternalIds(source, uids)`: the games behind store ids (Steam, GOG, Epic…).
  
  It returns a map from each found id to its game.
- 18e9670: Add `findByIdOrThrow()` and `firstOrThrow()`, which throw a `NotFoundError` instead of returning `null`.
- d2deace: `games.popular(type, { limit })`: the most popular games for a PopScore metric, in order and with their score.
  
  The query's `select` and `where` apply to the games.
- 3603124: `igdb-kit/proxy` and `createIGDB({ proxyUrl })`: query IGDB from the browser through your own server.
  
  The server keeps the credentials and can restrict endpoints, cap `limit`, authorize requests and cache answers.
- cceb9c5: Named ids for the reference tables: `Platform`, `GameType`, `Theme`, `ExternalGameSource` and others.
  
  They are generated from the API.
  
  Fields IGDB replaced (`games.category`, `release_dates.region`, `external_games.category`…) are removed from the types and rejected with the name of their replacement: IGDB accepts them but leaves them empty or no longer updates them, so a filter on one silently matched nothing or too little. The legacy enums only those fields used (`GameCategoryEnum`…) are removed too.
- d19a150: `query.sync({ since })` copies an endpoint, and `imageUrl()` builds the address of an image.
  
  `sync()` copies an endpoint page by page in id order, fetching large sets as parallel id ranges packed into multiqueries, and only what changed since a date with `since`. `imageUrl(imageId, size, { retina, format })` builds IGDB image URLs from an `image_id` or from the `url` field IGDB returns.
- bed087b: Webhooks: `igdb.webhooks` registers them, and `igdb-kit/webhooks` verifies and types their deliveries.
  
  `igdb.webhooks` registers, lists, tests and removes webhooks, and `ensure()` registers several endpoints at startup (idempotent, reactivates disabled ones). The new `igdb-kit/webhooks` entry point verifies deliveries and types them by endpoint and operation, with `webhookHandler` for fetch-style servers and `parseWebhook` for Express or Fastify.

### Patch Changes

- 217ab02: README: installation and Twitch credentials sections, badges, and an up-to-date status note.

## 0.1.0

### Minor Changes

- 64f5d72: First release: a typed IGDB client, with types generated from the official schema.
  
  It has exact result inference from selected fields, typed filters, a rate limiter shared per client id, automatic token renewal and typed errors.
- ccfbd11: Automatic batching: queries started together are grouped into multiqueries.
  
  They are sized by estimated response size, invalid or oversized blocks are isolated by splitting, identical queries in flight are deduplicated, and `batch()` runs typed queries together.
