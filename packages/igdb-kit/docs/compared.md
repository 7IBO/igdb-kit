# igdb-kit, fetch and the other clients

The same needs, written each way and run on IGDB on 27 December 2026. For one or two queries that never change, [`fetch` is enough](#when-fetch-is-enough).

igdb-api-node is IGDB's own client for Node.js. igdb-kit is neither made nor endorsed by IGDB. The codes leave out the imports, the client that [Getting started](getting-started.md) creates, and [the token](raw-api.md#get-a-token) that the two others need.

## A list of games

The ten best rated role-playing games on PlayStation 5, with 100 votes or more, without expansions or editions:

```ts
// With igdb-kit
const games = await igdb.games
  .select("name", "cover.image_id", "total_rating")
  .where((g) =>
    and(
      g.platforms.any(Platform.PlayStation5),
      g.genres.any(Genre.RolePlayingRPG),
      g.game_type.in(GameType.MainGame, GameType.Remake, GameType.Remaster),
      g.version_parent.isNull(),
      g.total_rating_count.gte(100),
    ),
  )
  .sort("total_rating", "desc")
  .limit(10);
```

```ts
// With fetch
const res = await fetch("https://api.igdb.com/v4/games", {
  method: "POST",
  headers: {
    "Client-ID": process.env.TWITCH_CLIENT_ID ?? "",
    Authorization: `Bearer ${process.env.IGDB_TOKEN}`,
  },
  body: `
    fields name, cover.image_id, total_rating;
    where platforms = (167) & genres = (12) & game_type = (0,8,9)
      & version_parent = null & total_rating_count >= 100;
    sort total_rating desc;
    limit 10;
  `,
});
if (!res.ok) throw new Error(`IGDB answered ${res.status}`);
const games = await res.json();
```

```js
// With igdb-api-node
const { data: games } = await igdb()
  .fields(["name", "cover.image_id", "total_rating"])
  .where([
    "platforms = (167)",
    "genres = (12)",
    "game_type = (0,8,9)",
    "version_parent = null",
    "total_rating_count >= 100",
  ])
  .sort("total_rating", "desc")
  .limit(10)
  .request("/games");
```

| | Requests | Ids to look up |
|---|---|---|
| **igdb-kit** | 1 | 0 |
| **fetch** | 1 | 5 |
| **igdb-api-node** | 1 | 5 |

One request and the same ten games each way, in about the same time once igdb-kit has its token. Its code says PlayStation 5 rather than 167, and TypeScript knows what each game holds.

## Twenty covers at once

Twenty components of a page each ask for the cover of their game at the same moment. IGDB allows four requests a second: past that, it refuses some of them.

```ts
// With igdb-kit
const cover = (id: number) =>
  igdb.games.select("name", "cover.image_id").findById(id);

const games = await Promise.allSettled(ids.map(cover));
```

```ts
// With fetch
type Game = { name?: string; cover?: { image_id?: string } };

async function cover(id: number) {
  const res = await fetch("https://api.igdb.com/v4/games", {
    method: "POST",
    headers: {
      "Client-ID": process.env.TWITCH_CLIENT_ID ?? "",
      Authorization: `Bearer ${process.env.IGDB_TOKEN}`,
    },
    body: `fields name, cover.image_id; where id = ${id};`,
  });
  if (!res.ok) throw new Error(`IGDB answered ${res.status}`);
  const [game] = (await res.json()) as Game[];
  return game;
}

const games = await Promise.allSettled(ids.map(cover));
```

```js
// With igdb-api-node
async function cover(id) {
  const { data } = await igdb()
    .fields(["name", "cover.image_id"])
    .where(`id = ${id}`)
    .request("/games");
  return data[0];
}

const games = await Promise.allSettled(ids.map(cover));
```

| | Requests | Refused | Covers |
|---|---|---|---|
| **igdb-kit** | 1 | 0 | 20 |
| **fetch** | 20 | 4 to 8 | 12 to 16 |
| **igdb-api-node** | 20 | 4 to 8 | 12 to 16 |

<!-- covers -->

igdb-kit gathers the queries started together: these twenty left as one, for twenty ids. By hand, gather the ids first and ask for them in one query. Each code ran three times. What IGDB refuses changes from one run to the next, not with the client: those that send twenty requests at once share one range. Three of the five [other packages](#the-other-packages) give the twenty too, in two to five seconds: igdb-kit takes 0.2.

## A search as you type

People type “gta 5” or “red dead 2”, and the list follows. A list of eight games, without mods, DLCs or editions:

```ts
// With igdb-kit
const search = (typed: string) =>
  igdb.searchAll(typed, {
    kinds: ["game"],
    limit: 8,
    select: { game: ["cover.image_id"] },
  });
```

```ts
// With fetch
type Game = {
  id: number;
  name?: string;
  total_rating_count?: number;
  cover?: { image_id?: string };
};

async function search(typed: string) {
  const words = typed.match(/[\p{L}\p{N}]+/gu);
  if (!words) return [];
  // % is anything between two words, before a last s (Marvel's) or a number (witcher3)
  const text = `*"${words.join("%").replace(/(?<=[a-z]{3})(?=s\b|\d)/gi, "%")}"*`;
  const kinds = "game_type = (0,2,4,8,9,10,11)";
  const res = await fetch("https://api.igdb.com/v4/multiquery", {
    method: "POST",
    headers: {
      "Client-ID": process.env.TWITCH_CLIENT_ID ?? "",
      Authorization: `Bearer ${process.env.IGDB_TOKEN}`,
    },
    body: `
      query games "names" {
        fields name, total_rating_count, cover.image_id;
        where name ~ ${text} & version_parent = null & ${kinds};
        sort total_rating_count desc;
        limit 500;
      };
      query alternative_names "other names" {
        fields game.name, game.total_rating_count, game.cover.image_id;
        where name ~ ${text} & game.version_parent = null & game.${kinds}
          & (game.total_rating_count > 0 | game.hypes > 0);
        limit 500;
      };
    `,
  });
  if (!res.ok) throw new Error(`IGDB answered ${res.status}`);
  const answers = (await res.json()) as { result: (Game & { game?: Game })[] }[];
  const games = answers.flatMap(({ result }) => result.map((row) => row.game ?? row));
  // Best known first: times 50 if the name is the whole text, times 2 if it holds it
  const plain = (name = "") =>
    name.normalize("NFD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const asked = plain(typed);
  const rank = ({ name, total_rating_count: known = 0 }: Game) =>
    (known + 1) * (plain(name) === asked ? 50 : plain(name).includes(asked) ? 2 : 1);
  return [...new Map(games.map((game) => [game.id, game])).values()]
    .sort((a, b) => rank(b) - rank(a))
    .slice(0, 8);
}
```

```js
// With igdb-api-node
async function search(typed) {
  const words = typed.match(/[\p{L}\p{N}]+/gu);
  if (!words) return [];
  // % is anything between two words, before a last s (Marvel's) or a number (witcher3)
  const text = `*"${words.join("%").replace(/(?<=[a-z]{3})(?=s\b|\d)/gi, "%")}"*`;
  const kinds = "game_type = (0,2,4,8,9,10,11)";
  const names = igdb()
    .query("games", "names")
    .fields("name, total_rating_count, cover.image_id")
    .where([`name ~ ${text}`, "version_parent = null", kinds])
    .sort("total_rating_count", "desc")
    .limit(500);
  const others = igdb()
    .query("alternative_names", "other names")
    .fields("game.name, game.total_rating_count, game.cover.image_id")
    .where([
      `name ~ ${text}`,
      "game.version_parent = null",
      `game.${kinds}`,
      "(game.total_rating_count > 0 | game.hypes > 0)",
    ])
    .limit(500);
  const { data } = await igdb().multi([names, others]).request("/multiquery");
  const games = data.flatMap(({ result }) => result.map((row) => row.game ?? row));
  // Best known first: times 50 if the name is the whole text, times 2 if it holds it
  const plain = (name = "") =>
    name.normalize("NFD").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const asked = plain(typed);
  const rank = ({ name, total_rating_count: known = 0 }) =>
    (known + 1) * (plain(name) === asked ? 50 : plain(name).includes(asked) ? 2 : 1);
  return [...new Map(games.map((game) => [game.id, game])).values()]
    .sort((a, b) => rank(b) - rank(a))
    .slice(0, 8);
}
```

Twenty well-known games were typed by the short name people give them, letter by letter from the third. Once typed, each way puts all twenty first, and does the same for the hundred best known games, typed whole in small letters, without punctuation. The table says how often the list held the game on the way, and how long one search takes. Its last line is IGDB's own `search` on `games`, with the same filters and the same order.

| | In the list, at each letter | One search |
|---|---|---|
| **igdb-kit** | 100% | 0.28 s |
| **fetch** | 100% | 0.18 s |
| **igdb-api-node** | 100% | 0.18 s |
| **IGDB's search** | 40% | 0.18 s |

<!-- typing -->

IGDB's own `search` takes whole words: `porta` gives it Porta Nubi. By hand, two filters in one request follow each letter as `searchAll()` does, a tenth of a second sooner, in 46 lines with `fetch` and 34 with igdb-api-node, instead of six.

They differ on other texts. Only `searchAll()` finds Pokémon Sword by its French name typed without accents, “pokemon epee”. Only the two filters find Minecraft for “craft”: `searchAll()` wants the start of a word. Each search takes one request, but `searchAll()` sends a second one, to IGDB's own `search`, when no name holds every word: “zelda botw” finds Breath of the Wild that way, and nothing with the filters. Whichever way, [wait until the typing stops](finding-games.md#in-your-app): IGDB takes four requests a second for your whole app.

## The same list on every page

IGDB keeps nothing between two calls: the list of genres, which hardly changes, costs a request each time. Here it is kept for a day.

```ts
// With igdb-kit
const genres = () => igdb.genres.select("name").limit(500).cache(); // for a day
```

```ts
// With fetch
const kept = new Map<string, { until: number; rows: Promise<unknown> }>();

function cached(path: string, body: string, ms: number) {
  const key = `${path} ${body}`;
  const hit = kept.get(key);
  if (hit && hit.until > Date.now()) return hit.rows;
  const rows = ask(path, body);
  kept.set(key, { until: Date.now() + ms, rows });
  rows.catch(() => kept.delete(key)); // an error is not kept
  return rows;
}

async function ask(path: string, body: string): Promise<unknown> {
  const res = await fetch(`https://api.igdb.com/v4/${path}`, {
    method: "POST",
    headers: {
      "Client-ID": process.env.TWITCH_CLIENT_ID ?? "",
      Authorization: `Bearer ${process.env.IGDB_TOKEN}`,
    },
    body,
  });
  if (!res.ok) throw new Error(`IGDB answered ${res.status}`);
  return res.json();
}

const genres = () => cached("genres", "fields name; limit 500;", 86_400_000); // a day
```

```js
// With igdb-api-node
async function genres() {
  const { data } = await igdb()
    .fields("name")
    .limit(500)
    .request("/genres");
  return data;
}
```

| | First call | Second call | Two at once |
|---|---|---|---|
| **igdb-kit** | 1 request | none | 1 request |
| **fetch** | 1 request | none | 1 request |
| **igdb-api-node** | 1 request | 1 request | 2 requests |

One line with igdb-kit. With `fetch`, 23, of which 11 for the cache: it fits around igdb-api-node too, which has none. In Next.js, [`"use cache"`](nextjs.md#a-game-asked-once-a-day) does it for all three.

## What comes back

| | igdb-kit | fetch | igdb-api-node |
|---|---|---|---|
| Rows | With the type of [the fields you select](queries.md#selecting-fields) | Without a type: you bring it, and nothing holds it to the query | The same, in `data` |
| One game | The game, or `null` | A list with one row, or none | The same, in `data` |
| A misspelled field | Your editor underlines it. In JavaScript, `Unknown field "naem" on Game. Did you mean "name"?`, and no request | Status 400, and why in the body | `Request failed with status code 400`, and why in its response |
| Too many requests | They wait their turn. After a refusal they leave again, for 30 seconds | Status 429 | An error, with status 429 |

## What else igdb-kit does

| You need | By hand | igdb-kit |
|---|---|---|
| A token | Ask Twitch, keep it two months, ask again after a 401 | Done, and shared by several servers [with Redis](production.md#several-servers) |
| Data in the browser | A route of your server, since the key is secret | [`igdb-kit/proxy`](production.md#from-the-browser) |
| Every row, past the first 500 | Page after page, each from the last id of the one before | [`iterate()`](queries.md#reading-results) |
| The games of a Steam library | A query on `external_games`, 500 ids at a time | [`findByExternalIds()`](finding-games.md#ids-from-a-store) |
| A game from its title in a store | Take off “PS5 Version”, search, then compare the titles | [`match()`](finding-games.md#a-title-alone), with a score |
| Its DLCs, editions and series | Two queries in one request, then a place for each game | [`family()`](linked-data.md#dlcs-editions-and-series) |
| The games of a studio | Pages of 500, and its role in each game to look for | [`catalog()`](linked-data.md#the-games-of-a-series-or-a-studio): all of them, with the role |
| The most played | Read the scores, then the games | [`popular()`](popularity.md) |
| A release calendar | Several dates for each game, to put in order | [`releases()`](releases.md), one line for a game |
| A date, a studio or a store to show | Pick the right rows, and name their values | [The functions of a game page](display.md), in [nine languages](languages.md) |
| A copy in your database | Read what changed, look for what was deleted | [`sync()`](local-copy.md), then `removed()` |
| IGDB in an AI assistant | IGDB's own server, in beta | [`npx igdb-kit mcp`](mcp.md) |

## The other packages

Five other clients of npm with a version since 2025, each used as its README shows, with its limiter and its retries when it has them. The mistakes are [the thirteen we chose](typescript.md#thirteen-mistakes), seen when your editor underlines them. The covers are those asked above, and the weight that of the client with the packages it brings, bundled for Node.js with Bun, minified and compressed.

| Package | Version | Mistakes seen | Twenty covers | Weight |
|---|---|---|---|---|
| igdb-kit | 0.14.0 | 10 of 13 | 20, with 1 request in 0.2 s | 52 KB |
| [@liry24/igdb](https://www.npmjs.com/package/@liry24/igdb) | 4.5.2, Dec 2026 | 8 of 13 | 20, with 20 requests in 4.2 s | 8 KB |
| [@phalcode/ts-igdb-client](https://www.npmjs.com/package/@phalcode/ts-igdb-client) | 1.0.31, Jun 2026 | 7 of 13 | 12 to 16, with 20 requests in 0.2 s | 74 KB |
| [@api-wrappers/igdb-wrapper](https://www.npmjs.com/package/@api-wrappers/igdb-wrapper) | 1.1.1, Aug 2026 | 5 of 13 | 20, with 20 requests in 4.9 s | 10 KB |
| [@carlosnc/igdb-sdk](https://www.npmjs.com/package/@carlosnc/igdb-sdk) | 0.1.1, May 2026 | 4 of 13 | 20, with 33 to 36 requests in 2.1 s | 3 KB |
| [igdb-api-node](https://www.npmjs.com/package/igdb-api-node) | 6.0.5, Feb 2025 | 0 of 13 | 12 to 16, with 20 requests in 0.2 s | 85 KB |

The two slowest keep to IGDB's four requests a second. Four of the five can also put several queries in one request, when you write it that way.

[The script](https://github.com/7IBO/igdb-kit/blob/main/site/scripts/compared.ts) that installs them, runs them and counts is in the repository. If a figure is no longer true, [open an issue](https://github.com/7IBO/igdb-kit/issues).

## When fetch is enough

- **One or two queries that never change**: the same request and the same rows, in about the same time.
- **All the ids at hand**: one query gives the twenty covers.
- **Names sent whole**, on Enter: IGDB's own `search` found [the hundred](#a-search-as-you-type), with its rows sorted like those of the codes there.
- **Another language than JavaScript**: [The raw API](raw-api.md) has the requests to send.

## What it asks of you

- **To install**: Node.js 20 or later, Bun or Cloudflare Workers. No other package comes with it, and its license is MIT.
- **To load**: 52 KB minified and compressed, on your server. In a browser, the client of [`igdb-kit/browser`](production.md#from-the-browser) takes 30 KB to start, `imageUrl()` alone less than 1 KB, and all the functions of [A game page](display.md) less than 25 KB.
- **To update**: igdb-kit is young, on npm since October 2026. Until its version 1.0, a new 0.x can change the API: the [changelog](https://igdb-kit.7ibo.dev/changelog) says how.
- **To leave**: `toApicalypse()` gives the text of a query, for the raw API. Only replace a name given to `named()`, `developedBy()` or `publishedBy()` by its id: IGDB is slow to filter on a name. `igdb.raw()` does the reverse, and sends yours as it is.

## Next

- [Getting started](getting-started.md): a first query
- [Moving to igdb-kit](migrating.md): from `fetch` or another client, one query at a time
- [TypeScript](typescript.md): what your editor says, and what IGDB answers
