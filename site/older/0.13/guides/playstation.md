# PlayStation ids

Sony gives several ids to one game, and IGDB keeps one of them: the concept.

| Id | Looks like | Where you meet it | In IGDB |
|---|---|---|---|
| Concept | `201930` | The address of a game in the PlayStation Store | Yes |
| Title id | `PPSA01234_00` on PS5, `CUSA05678_00` on PS4 | The games that a player played | Almost never |
| Product | `EP1805-PPSA12544_00-HKSILKSONGPS5000` | The address of an edition or a DLC | No |
| Trophies | `NPWR…` | The trophies of a player | No |

## From a concept to the game

```ts
import { ExternalGameSource } from "igdb-kit";

const games = await igdb.games
  .select("name", "game_type", "version_parent")
  .findByExternalIds(ExternalGameSource.PlaystationStoreUS, ["201930", "204794"]);

games.get("201930")?.name; // "Grand Theft Auto V"
```

`parseStoreUrl()` reads the concept in an address such as `store.playstation.com/en-us/concept/201930`.

## From a title id to its concept

Go through the concept: Sony gives it as `concept.id`, beside the title id, in the list of the games that a player played. igdb-kit does not call Sony. For title ids you already have, the public list [PlayStation-Titles](https://github.com/andshrew/PlayStation-Titles) gives the concept of each.

Of 200 title ids taken at random from this list, 189 led to a game this way, against 3 when we looked for the title id itself in IGDB.

## Check the game you found

The concept is nearly always the right game. Of these 189, three led to another one: Sony files a soundtrack or a free episode under the concept of its game. A few led to an edition or a remaster. When the difference counts, compare `game_type` and `version_parent` with what the title is.

## Without a concept

Search by name, with the console:

```ts
const [best] = await igdb.games
  .select("name")
  .match({ name: "ELDEN RING PS4 & PS5", platforms: ["PS4", "PS5"] });

best; // { game: { id: 119133, name: "Elden Ring" }, score: 0.95, title: "Elden Ring", matched: "name" }
```

[Finding games, a title alone](/guides/finding-games#a-title-alone) says how to read the score.

## Next

- [Finding games](/guides/finding-games): Steam, GOG, Epic and Xbox ids, and a search box
- [A game page](/guides/display): what to show of the game you found
- [Limits, errors and cache](/guides/client): thousands of ids, at 4 requests a second
