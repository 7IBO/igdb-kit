# TypeScript

igdb-kit knows IGDB's 91 endpoints, their fields and their fixed values. Your editor completes them as you type, and underlines a mistake before the request leaves.

## The type of an answer

The type follows the fields you select. With `fetch` you bring it, written by hand or from a package of types, and nothing holds it to the request:

```ts
// With igdb-kit
const [game] = await igdb.games.select("name", "cover.image_id").limit(1);

game?.cover?.image_id; // string | undefined
```

```ts
// With fetch
type Game = { id: number; name?: string; cover?: { id: number; image_id?: string } };

const res = await fetch("https://api.igdb.com/v4/games", {
  method: "POST",
  headers: {
    "Client-ID": process.env.TWITCH_CLIENT_ID ?? "",
    Authorization: `Bearer ${process.env.IGDB_TOKEN}`,
  },
  body: "fields name, cover.image_id; limit 1;",
});
if (!res.ok) throw new Error(`IGDB answered ${res.status}`);
const [game] = (await res.json()) as Game[];

game?.cover?.image_id; // string | undefined
```

Every field but `id` can be missing, since IGDB leaves out what it does not know: hence the `?`. [Selecting fields](queries.md#selecting-fields) shows the type of each kind of field.

When a condition chooses between `platforms` and `platforms.name`, write one query for each: in a single `select()`, the type always says rows, never ids.

## Thirteen mistakes

Easy to make, and tried on 27 December 2026. The editor underlines ten of them, and igdb-kit stops two more before they leave. Sent to IGDB all the same, as `fetch` does, six get an answer without an error: the page is wrong or breaks, and nothing says why.

| You write | Your editor | Sent to IGDB |
|---|---|---|
| `.select("naem")` | No field has this name | Refused: `Invalid field name: 'naem'` |
| `.select("cover.imageid")` | No field of a cover has this name | Refused: `Invalid field name: 'cover.imageid'` |
| `.select("category")` | No field has this name: IGDB replaced it | The games without it, no error |
| `game.summary`, without selecting it | The answer does not hold it | The games without it, no error |
| `game.cover.image_id` | `'game.cover' is possibly 'undefined'` | Over 60,000 games have no cover: the page breaks on them |
| `g.rating.gte("90")` | A number is expected | Refused: `Syntax Error` |
| `g.platforms.eq(Platform.PlayStation5)` | A list takes `any()`, `all()` or `none()` | Only the games on that platform alone: about 400, out of over 15,000 |
| `.sort("cover.image_id")` | Not a field that sorts | Games in no order, no error |
| `g.platforms.any(99999)` | Nothing, and it leaves. A wrong name, such as `Platform.PS5`, is underlined | No game, no error |
| `igdb.game` | `Did you mean 'games'?` | Refused: `Endpoint POST /game not found` |
| `igdb.genres.search("adventure")` | `This endpoint does not support search` | Refused: `Cannot search for genre` |
| `.limit(1000)` | Nothing. igdb-kit stops it: `limit must be an integer between 0 and 500` | Refused: `Request limit to high` |
| `g.rating.gte(89.5)` | Nothing. igdb-kit stops it: `IGDB takes whole numbers only in a filter` | Refused: `Invalid filter operation` |

An enum goes with its own table too: `g.platforms.any(Genre.Shooter)` is underlined. IGDB would read the number 5, and give the games on Wii.

[The other packages](compared.md#the-other-packages) were given the same thirteen.

## In JavaScript

Nothing is underlined, and igdb-kit still reads a query before it sends it. A wrong field, filter, sort, search or limit is refused there. The message says what is wrong, and what to write instead when igdb-kit knows it:

```js
await igdb.games.select("naem");
// Unknown field "naem" on Game. Did you mean "name"?

await igdb.games.select("category");
// "category" was replaced by IGDB and is empty or no longer updated: use "game_type" instead
```

igdb-kit stops nine of the thirteen this way, and JavaScript a tenth: `igdb.game` is `undefined`. One still leaves: an id that no platform has, which gets no game and no error. The other two show in the answer: a field you did not select, or a cover that the game does not have, is `undefined`.

## Types to reuse

| The type of | Is |
|---|---|
| A row, once its fields have a name | `ResultOf<typeof gameCard>`: [an example](queries.md#selecting-fields) |
| A query on an endpoint | `QueryOf<"games">` |
| An id of an enum | `PlatformId`, `GenreId`…: a function that takes a `PlatformId` refuses `Genre.Shooter` |
| The client | `IGDBClient` |

They are tested on TypeScript 5.9, 6.0 and 7.0. Keep `strict` on: without it, TypeScript says nothing of a value that can be missing.

## Next

- [Queries](queries.md): fields, filters, sort and pages
- [Conventions](conventions.md): how names, methods and options are chosen
