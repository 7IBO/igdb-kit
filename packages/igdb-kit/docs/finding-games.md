# Finding games

How to go from what you have, a text, a store's id or a title, to the games of IGDB.

| You have | Use |
|---|---|
| A text that someone types | `searchAll()` |
| Ids or links from Steam, GOG, Epic, Xbox or Twitch | `findByExternalIds()` |
| Ids from PlayStation | [PlayStation ids](playstation.md) |
| A title from a store or a list, without an id | `match()` |

## A search box

`searchAll()` gives the games that match a text, best match first, with the fields you select:

```ts
const hits = await igdb.searchAll("witche", {
  kinds: ["game"],
  limit: 5,
  select: { game: ["slug", "cover.image_id"] },
});

hits[0]?.name; // "The Witcher 3: Wild Hunt"
hits[0]?.game.cover?.image_id; // "coaarl"
```

Without `kinds`, it also gives characters, series, platforms and themes: `kind` says what each hit is. For a company, filter `companies` by name.

IGDB's own `search` waits for whole words, mixes mods and DLCs with the games, and gives them in an order of its own. `searchAll()` changes four things:

- **A word can be unfinished**: “cyberpu” finds Cyberpunk 2077. A number reads both ways, as in “gta 5” and “witcher3”, and an accent can be left out. A typo finds nothing.
- **The games people look for come first**: how well a name answers the text and how known the game is count together. “souls” gives Dark Souls III before the games called Souls.
- **Mods, DLCs, bundles and editions are left out.** Expansions stay, such as Blood and Wine. `gameTypes` and `includeEditions` change that.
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

The page calls a route of your server, and the route calls IGDB. In Next.js, with [the client of the app](nextjs.md#one-client-for-the-app):

```ts
// app/api/search/route.ts
import { igdb } from "@/lib/igdb";

export async function GET(request: Request) {
  const text = new URL(request.url).searchParams.get("q") ?? "";
  const hits = await igdb.searchAll(text, {
    kinds: ["game"],
    limit: 8,
    select: { game: ["slug", "cover.image_id"] },
  });
  return Response.json(hits);
}
```

This search takes one request, and a second one when no name holds every word, as for “zelda botw”. A selection with a `*` adds one, and so do fields that cross more than five relations in all: `cover.image_id` crosses one, `involved_companies.company.name` two. Your whole app has 4 a second: call the route when the typing stops, not at each letter. An empty text gives `[]` without a request.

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
| PlayStation | `PlaystationStoreUS` | `204794`, the [concept](playstation.md) |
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
| 1 | the name of the game: capitals, accents and signs such as ™ do not count |
| 0.98 | its name and what a store adds, such as “PS5 Version” |
| 0.97 | another of its titles, such as the French one |
| 0.95 | its name and an edition, such as “GOTY Edition” |
| below 0.9 | only close to it |

The title is enough: `match("Dark Souls III")`. But several games can have the same name, and IGDB has 16 called Doom. `platforms` and `year` lower the ones that do not agree, and a year in brackets in the title counts too: “DOOM (2016)”. Keep the first game when its score is 0.9 or more and the next one has less; let a person choose for the others. From 0.9 on, only the games with that very title come: for the editions of a game, ask [`family()`](linked-data.md#dlcs-editions-and-series).

```ts
if (best && best.score >= 0.9 && (next?.score ?? 0) < best.score) save(best.game.id);
```

A title that IGDB does not have gives `[]`, or games below 0.9. For a list of titles, send them at the same time with `Promise.all`: about three share a request.

## Next

- [PlayStation ids](playstation.md): from a player's games to IGDB's
- [A game page](display.md): the date, the studios, the stores and the score of the game you found
- [Local copy](local-copy.md): your own search, on IGDB's games in your database
