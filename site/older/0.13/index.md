# Getting started

IGDB is Twitch's video game database: almost 400,000 games with their dates, covers, studios, stores and ratings, free to query. igdb-kit is a TypeScript client for it. You name the fields you want, igdb-kit writes the query, and the answer is typed from those fields.

## Install

```sh
npm install igdb-kit@0.13
```

It has no dependency and runs on Node.js 20 or later, on Bun and on [Cloudflare Workers](/guides/frameworks#cloudflare-workers). You also need a key, which is free: the client id and secret of a Twitch application, since IGDB belongs to Twitch. [Get one](/guides/raw-api#get-a-key) in five minutes.

## Your first query

Put the key in a file named `.env`, and keep that file out of git:

```sh
TWITCH_CLIENT_ID=…
TWITCH_CLIENT_SECRET=…
```

Then ask for the two best known games on PlayStation 5, in `index.mts`:

```ts
import { createIGDB, Platform } from "igdb-kit";

const igdb = createIGDB({
  clientId: process.env.TWITCH_CLIENT_ID!,
  clientSecret: process.env.TWITCH_CLIENT_SECRET!,
});

const games = await igdb.games
  .select("name", "first_release_date", "cover.image_id")
  .where((g) => g.platforms.any(Platform.PlayStation5))
  .sort("total_rating_count", "desc")
  .limit(2);

console.log(games);
```

Run it with `node --env-file=.env index.mts`, with `bun index.mts`, or on Node.js 20 with `npx tsx --env-file=.env index.mts`:

```json
[
  {
    "id": 1020,
    "name": "Grand Theft Auto V",
    "first_release_date": 1379376000,
    "cover": { "id": 120937, "image_id": "co2lbd" }
  },
  {
    "id": 1942,
    "name": "The Witcher 3: Wild Hunt",
    "first_release_date": 1431993600,
    "cover": { "id": 480513, "image_id": "coaarl" }
  }
]
```

The answer has the type of the query: `games[0].cover?.image_id` is a `string` or `undefined`, since IGDB leaves out what it does not know, and `games[0].summary` does not compile, since the query does not ask for it.

A date is in seconds and an image is an id. [A game page](/guides/display) writes the first as “Sep 17, 2013”, and `imageUrl("co2lbd", "cover_big")` gives [the address of the cover](https://images.igdb.com/igdb/image/upload/t_cover_big/co2lbd.jpg).

## Where to go next

| You want | Read |
|---|---|
| Games on a site | [Next.js](/guides/nextjs) or [another framework](/guides/frameworks), then [A game page](/guides/display) |
| A game from its title or its Steam id | [Finding games](/guides/finding-games) |
| To choose between igdb-kit, `fetch` and another client | [igdb-kit, fetch and the other clients](/guides/compared) |
| IGDB in Python, PHP or another language | [The raw API](/guides/raw-api) |
| An assistant that writes the code, or reads IGDB | [With an AI](/guides/mcp) |

igdb-kit is not made or endorsed by IGDB or Twitch. The API is free, and a commercial project first asks IGDB for a partnership: [the terms](/guides/raw-api#terms).
