# igdb-kit, fetch and the other clients

The same needs, written each way and run on IGDB on 24 December 2026. For one or two queries that never change, [`fetch` is enough](#when-fetch-is-enough).

igdb-api-node is IGDB's own client for Node.js. The codes leave out the imports, and the client that [Getting started](getting-started.md) creates.

## A list of games

The ten best rated role-playing games on PlayStation 5, without DLCs and editions:

```ts
// With igdb-kit
const games = await igdb.games
  .select("name", "cover.image_id", "total_rating")
  .where((g) =>
    and(
      g.platforms.any(Platform.PlayStation5),
      g.genres.any(Genre.RolePlayingRPG),
      g.total_rating_count.gte(100),
      g.mainGames(),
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
    where platforms = (167) & genres = (12) & total_rating_count >= 100
      & game_type = (0,2,4,8,9,10,11) & version_parent = null & themes != (42)
      & (game_status = null | game_status != (5,6,7));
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
    "total_rating_count >= 100",
    "game_type = (0,2,4,8,9,10,11)",
    "version_parent = null",
    "themes != (42)",
    "(game_status = null | game_status != (5,6,7))",
  ])
  .sort("total_rating", "desc")
  .limit(10)
  .request("/games");
```

| | Requests | Ids to look up |
|---|---|---|
| **igdb-kit** | 1 | 0 |
| **fetch** | 1 | 13 |
| **igdb-api-node** | 1 | 13 |

The request, the games and the time are the same. With igdb-kit the code says PlayStation 5 rather than 167, and TypeScript knows what each game holds.

## Twenty covers at once

Twenty components of a page each ask for their game at the same moment. IGDB allows four requests a second: past that, it refuses some of them.

```ts
// With igdb-kit
const cover = (id: number) =>
  igdb.games.select("name", "cover.image_id").findById(id);

const games = await Promise.allSettled(ids.map(cover));
```

```ts
// With fetch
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
  const [game] = await res.json();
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
| **igdb-kit** | 2 | 0 | 20 |
| **fetch** | 20 | 6 to 7 | 13 to 14 |
| **igdb-api-node** | 20 | 6 to 8 | 12 to 14 |

igdb-kit puts the queries started together in one request, ten at a time. By hand, gather the twenty ids first and ask for them in one query.

## The same list on every page

IGDB keeps nothing between two calls: the list of genres, which hardly changes, costs a request each time. Here it is kept for a day.

```ts
// With igdb-kit
const genres = () => igdb.genres.select("name").limit(500).cache(86_400_000); // a day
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

One line with igdb-kit, 23 with `fetch`. igdb-api-node has no cache: the one written for `fetch` fits around it.

## What comes back

| | igdb-kit | fetch | igdb-api-node |
|---|---|---|---|
| Rows | With the type of [the fields you select](queries.md#selecting-fields) | Without a type: write it by hand | The same, in `data` |
| One game | The game, or `null` | A list with one row, or none | The same, in `data` |
| A misspelled field | Your editor underlines it. In JavaScript, `Unknown field "naem" on Game`, and no request | Status 400, and why in the body | `Request failed with status code 400`, and why in its response |
| Too many requests | They wait their turn, and leave again after a refusal | Status 429 | An error, with status 429 |

## What else igdb-kit does

| You need | By hand | igdb-kit |
|---|---|---|
| A token | Ask Twitch, keep it two months, ask again after a 401 | Done, and shared by several servers [with Redis](production.md#several-servers) |
| Data in the browser | A route of your server, since the key is secret | [`igdb-kit/proxy`](production.md#from-the-browser) |
| Every row, past the first 500 | Page after page, each from the last id of the one before | [`iterate()`](queries.md#reading-results) |
| A search box | For “zelda”, 4 games in 10 are mods | [`searchAll()`](finding-games.md#a-search-box): no mods, and titles in other languages |
| The games of a Steam library | A query on `external_games`, 500 ids at a time | [`findByExternalIds()`](finding-games.md#ids-from-a-store) |
| A game from its title in a store | Search, then compare the titles | [`match()`](finding-games.md#a-title-alone), with a score |
| Its DLCs, editions and series | The games that point to it, then those of its series | [`family()`](linked-data.md#dlcs-editions-and-series), in one request |
| The games of a studio | Pages of 500, and its role in each game to look for | [`catalog()`](linked-data.md#the-games-of-a-series-or-a-studio): all of them, with the role |
| The most played | Read the scores, then the games | [`popular()`](popularity.md) |
| A release calendar | Several dates for each game, to put in order | [`releases()`](releases.md), one line for a game |
| A date, a studio or a store to show | Pick the right rows, and name their values | [The functions of a game page](display.md), in [nine languages](languages.md) |
| A copy in your database | Read what changed, look for what was deleted | [`sync()`](local-copy.md), then `removed()` |
| IGDB in an AI assistant | IGDB's own server, in beta | [`npx igdb-kit mcp`](mcp.md) |

## The other packages

Five other packages of npm for IGDB, each used as its README shows, with its limiter and its retries when it has them. The editor reads [thirteen common mistakes](typescript.md#thirteen-mistakes), and the page asks for the twenty covers above.

| Package | Last version | Mistakes underlined | Covers received |
|---|---|---|---|
| igdb-kit | 0.13.1, Dec 2026 | 11 of 13 | 20, in 0.2 s |
| [@liry24/igdb](https://www.npmjs.com/package/@liry24/igdb) | 4.5.2, Dec 2026 | 8 of 13 | 20, in 4.2 s |
| [@phalcode/ts-igdb-client](https://www.npmjs.com/package/@phalcode/ts-igdb-client) | 1.0.31, Jun 2026 | 7 of 13 | 13 to 15, in 0.2 s |
| [@api-wrappers/igdb-wrapper](https://www.npmjs.com/package/@api-wrappers/igdb-wrapper) | 1.1.1, Aug 2026 | 5 of 13 | 20, in 4.8 s |
| [@carlosnc/igdb-sdk](https://www.npmjs.com/package/@carlosnc/igdb-sdk) | 0.1.1, May 2026 | 4 of 13 | 20, in 2.1 s |
| [igdb-api-node](https://www.npmjs.com/package/igdb-api-node) | 6.0.5, Feb 2025 | 0 of 13 | 12 to 14, in 0.2 s |

[The script](https://github.com/7IBO/igdb-kit/blob/main/site/scripts/compared.ts) that installs them, runs them and counts is in the repository. If a figure is no longer true, [open an issue](https://github.com/7IBO/igdb-kit/issues).

## When fetch is enough

- **One or two queries that never change**: the request, the rows and the time are the same.
- **All the ids at hand**: one query gives the twenty covers.
- **Another language than JavaScript**: [The raw API](raw-api.md) has the requests to send.

## What it asks of you

- **To install**: Node.js 20 or later, Bun or Cloudflare Workers. No other package comes with it, and its license is MIT.
- **To load**: 36 KB compressed, on your server. In a browser, `imageUrl()` alone takes less than 1 KB, and all the functions of [A game page](display.md) 15 KB.
- **To leave**: `toApicalypse()` gives the text of a query, for the raw API. Only replace a name given to `named()`, `developedBy()` or `publishedBy()` by its id: IGDB is slow to filter on a name. `igdb.raw()` does the reverse, and sends yours as it is.

## Next

- [Getting started](getting-started.md): a first query
- [Moving to igdb-kit](migrating.md): from `fetch` or another client, one query at a time
- [TypeScript](typescript.md): what your editor says, and what IGDB answers
