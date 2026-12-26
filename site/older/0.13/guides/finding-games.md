# Finding games

How to go from what you have, a text, a store's id or a title, to the games of IGDB.

| You have | Use |
|---|---|
| A text that someone types | `searchAll()` |
| Ids or links from Steam, GOG, Epic, Xbox or Twitch | `findByExternalIds()` |
| Ids from PlayStation | [PlayStation ids](/guides/playstation) |
| A title from a store or a list, without an id | `match()` |

## A search box

`searchAll()` gives the games that match a text, best match first, with the fields you select:

```ts
const hits = await igdb.searchAll("witcher", {
  kinds: ["game"],
  limit: 5,
  select: { game: ["slug", "cover.image_id"] },
});

hits[0]?.name; // "The Witcher 3: Wild Hunt"
hits[0]?.game.cover?.image_id; // "coaarl"
```

Without `kinds`, it also gives characters, series, platforms and themes: `kind` says what each hit is. IGDB does not search companies.

IGDB's own `search` mixes mods and DLCs with the games, and gives them in an order of its own. `searchAll()` changes three things:

- **Mods, DLCs and editions are left out.** Expansions stay, such as Blood and Wine. `gameTypes` and `includeEditions` change that.
- **The closest names come first**: the exact name, then the names that start with the text. Among equals, the game with the most votes.
- **Titles in other languages count.** “Pokémon Épée” finds Pokémon Sword: the hit has `matched: "alternative_name"`, and the title it was found by in `alternative_name`.

To search one platform only, filter the games as in a query:

```ts
import { Platform } from "igdb-kit";

const onSwitch = await igdb.searchAll("zelda", {
  kinds: ["game"],
  where: { game: (g) => g.platforms.any(Platform.NintendoSwitch) },
});
```

### In your app

The page calls a route of your server, and the route calls IGDB. In Next.js, with [the client of the app](/guides/nextjs#one-client-for-the-app):

```ts
// app/api/search/route.ts
import { igdb } from "@/lib/igdb";

export async function GET(request: Request) {
  const text = new URL(request.url).searchParams.get("q") ?? "";
  const hits = await igdb.searchAll(text, {
    kinds: ["game"],
    limit: 8,
    maxRows: 500, // two requests at most
    select: { game: ["slug", "cover.image_id"] },
  });
  return Response.json(hits);
}
```

Without `maxRows`, a common word such as “super” takes four or five requests, and your whole app has 4 a second. With it, a very common word alone can miss a known game: “world” does not give World of Warcraft, and “world warcraft” does.

Call the route when the typing stops, not at each letter. An empty text gives `[]` without a request.

### The best known first

A game that nobody rated comes first when the text is its exact name: for “souls”, three games called Souls come before Dark Souls. To start with the best known, sort the hits by their number of votes:

```ts
const known = await igdb.searchAll("souls", {
  kinds: ["game"],
  limit: 100,
  select: { game: ["total_rating_count"] },
});

known.sort(
  (a, b) => (b.game.total_rating_count ?? 0) - (a.game.total_rating_count ?? 0),
);
// Dark Souls III, Dark Souls, Dark Souls II…
```

## Ids from a store

```ts
import { ExternalGameSource } from "igdb-kit";

const games = await igdb.games
  .select("name", "cover.image_id")
  .findByExternalIds(ExternalGameSource.Steam, ["292030", "570"]);

games.get("292030")?.name; // "The Witcher 3: Wild Hunt"
```

Give all the ids at once, even a whole Steam library: igdb-kit splits them into requests. An id that IGDB does not know is not in the `Map`.

| Store | `ExternalGameSource` | The id |
|---|---|---|
| Steam | `Steam` | `292030`, in the address |
| Xbox | `Microsoft`, and `XboxGamePassUltimateCloud` for the ids it does not have | `BR765873CQJD`, in the address |
| GOG | `GOG` | `1207664643`, not in the address |
| Epic | `EpicGamesStore` | 32 letters and digits, not in the address |
| PlayStation | `PlaystationStoreUS` | `204794`, the [concept](/guides/playstation) |
| Twitch | `Twitch` | `115977`, the `game_id` of a stream |

`parseStoreUrl()` reads the id in a link that someone pastes:

```ts
import { ExternalGameSource } from "igdb-kit";
import { parseStoreUrl } from "igdb-kit/game";

const link = parseStoreUrl("https://store.steampowered.com/app/292030/The_Witcher_3/");
// { store: "steam", kind: "app", id: "292030" }

if (link?.store === "steam") {
  await igdb.games
    .select("name")
    .findByExternalIds(ExternalGameSource.Steam, [link.id]);
}
```

An address of GOG or Epic gives a name, `the_witcher_3_wild_hunt`: pass it to `match()`.

## A title alone

`match()` gives the games that a title may be, five at most, best first:

```ts
const [best, next] = await igdb.games
  .select("name")
  .match({ name: "DARK SOULS™ III", platforms: ["PS4"], year: 2016 });

best; // { game: { id: 11133, name: "Dark Souls III" }, score: 1, title: "Dark Souls III", matched: "name" }
```

| Score | The title is |
|---|---|
| 1 | the name of the game |
| 0.97 | another of its titles, such as the French one |
| 0.95 | its name, without “GOTY Edition” or “PS5 Version” |
| below 0.9 | only close to it |

Several games can have the same name: IGDB has 16 called Doom. `platforms` and `year` lower the ones that do not agree. Keep the first game when its score is high and the next one has less; let a person choose for the others:

```ts
if (best && best.score >= 0.95 && (next?.score ?? 0) < best.score) save(best.game.id);
```

## Next

- [PlayStation ids](/guides/playstation): from a player's games to IGDB's
- [A game page](/guides/display): the date, the studios, the stores and the score of the game you found
- [Local copy](/guides/local-copy): your own search, on IGDB's games in your database
