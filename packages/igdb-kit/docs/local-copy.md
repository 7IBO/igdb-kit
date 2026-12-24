# Local copy

IGDB answers 4 requests a second, enough for a site that shows a page at a time. With a copy in your own database you can write your own search, sort on anything, and answer when IGDB does not. IGDB encourages it ([Terms](raw-api.md#terms)). Its commercial partners can also download it whole, as dumps that igdb-kit does not read.

igdb-kit reads the endpoints, and you save their rows. Below, `db` is your own code.

## The first copy

`sync()` reads a whole endpoint, a page after the other:

```ts
for await (const games of igdb.games.select("*").sync()) {
  await db.saveGames(games); // 500 at most, each with its id as the key
}
```

| Endpoint | Rows |
|---|---|
| `games` | 397,000: with every field, a minute and a half and 770 MB |
| `covers` | 367,000 |
| `release_dates` | 617,000 |
| `involved_companies`, `companies` | 306,000 and 79,000 |
| `websites` | 1,033,000 |
| `screenshots` | 1,813,000 |
| `platforms`, `genres`, `themes` | 220, 23 and 22 |

A relation is an id: `cover: 480513` is a row of `covers`, to copy too. Select the fields you use rather than `"*"`, and the copy is faster and lighter.

For several endpoints, loop over their names:

```ts
for (const name of ["platforms", "genres", "games", "covers"] as const) {
  for await (const rows of igdb[name].select("*").sync()) {
    await db.save(name, rows);
  }
}
```

## Each day, what changed

Keep the time of each run, and pass it to the next one as `since`:

```ts
const last: Date = await db.lastRun();
const since = new Date(last.getTime() - 10 * 60_000); // ten minutes earlier
const startedAt = new Date();

for (const name of ["games", "release_dates", "companies"] as const) {
  for await (const rows of igdb[name].select("*").sync({ since })) {
    await db.save(name, rows);
  }
}

await db.saveRun(startedAt);
```

About 14,000 games change in a day: 27 requests and 7 seconds. The ten minutes are there because the dates follow IGDB's clock, not yours, and a row read twice is only saved twice.

### Endpoints without a date

23 endpoints have no `updated_at`, such as `covers`, `screenshots`, `websites` and `alternative_names`: `since` does not compile on them. Read the rows of the games that changed:

```ts
const ids = changedGames.flatMap((game) => game.cover ?? []);

for await (const covers of igdb.covers.select("*").sync({ ids })) {
  await db.saveCovers(covers);
}
```

A game gets a new date when it gets a new cover, screenshot or website. IGDB does not say whether it does when one of them is edited: read these endpoints whole once a week too.

## What was deleted

A deleted row is in no answer. `removed()` takes the ids you hold and gives those that IGDB no longer has:

```ts
const gone = await igdb.games.removed(await db.gameIds());
// [{ id: 422306, reason: "Duplicate", replacement: 399156 }, …]
```

`replacement` is the game that took its place. IGDB gives no reason for most deletions: both are then `null`.

Run it on each endpoint you copy, once a week for example. 5,000 ids take 2 to 5 requests.

## Webhooks

IGDB can call your server each time a row changes:

```ts
import { webhookRouter } from "igdb-kit/webhooks";

const secret = process.env.IGDB_WEBHOOK_SECRET!; // a text you choose, which IGDB sends back

export const hooks = webhookRouter({ secret })
  .on("games", ["create", "update"], (game) => db.saveGames([game]))
  .on("games", "delete", ({ id }) => db.removeGame(id));

await igdb.webhooks.ensure({
  url: "https://example.com/api/igdb",
  secret,
  routes: hooks.routes,
});
```

`hooks.handler` takes a `Request` and gives a `Response`. In Next.js, the route of this address is one line: `export const POST = hooks.handler`. For Express, see `dispatch()`.

Call `ensure()` each time your server starts. IGDB turns a webhook off after 5 failures, and `ensure()` turns it on again. Keep the daily `sync()` too, for the calls that were lost.

## Create the tables

`igdb-kit/schema` describes each endpoint, without a request:

```ts
import { endpointSchema } from "igdb-kit/schema";

const { fields, linkedFrom } = endpointSchema("games");

fields[1]; // { name: "age_ratings", type: "relation", endpoint: "age_ratings", array: true, … }
linkedFrom[0]; // { endpoint: "alternative_names", field: "game", array: false }
```

`fields` gives the columns and their types, and `linkedFrom` the columns to index in your other tables. `endpointNames` lists the 91 endpoints. In another language, read [openapi.json](https://igdb-kit.7ibo.dev/openapi.json).

## Show a stored game

The functions of [A game page](display.md) read your rows as they read IGDB's answers. Put the rows in the field that held their ids:

```ts
import { releaseDate, storeLinks } from "igdb-kit/game";

const game = {
  ...stored, // a row of games
  release_dates: await db.releaseDatesOf(stored.id),
  websites: await db.websitesOf(stored.id),
  external_games: await db.externalGamesOf(stored.id), // storeLinks() reads both
};

releaseDate(game, { locale: "fr-FR" });
storeLinks(game, { locale: "fr-FR" });
```

## Next

- [In production](production.md): several servers, and what to watch
- [Popularity, what climbs](popularity.md#what-climbs-what-falls): a ranking kept each day
- [Queries](queries.md): the filters that a copy can start from
