# Linked data

IGDB spreads a game over many endpoints: its cover is in `covers`, its playtime in `game_time_to_beats`. A field that leads from one to the other is a relation, and how to read it depends on the side that has it:

| You want | Use |
|---|---|
| What the game points to: its cover, its platforms, its genres | A dot in `select()`: `"cover.image_id"` |
| What points to the game: its playtime, its characters, its events | `findByGames()` |
| Its DLCs, its editions, its series | `family()` |
| The games of a series, of a studio | `series()`, `catalog()` |
| Several of these in one answer | `defineView()` |

The dot is in [Selecting fields](queries.md#selecting-fields). The rest is here.

## Rows that point to a game

A game has no field for its playtime: `game_time_to_beats` has one for the game. `findByGames()` reads these rows for a list of games:

```ts
const times = await igdb.game_time_to_beats
  .select("normally")
  .findByGames([1942, 1020]); // The Witcher 3, Grand Theft Auto V

times.get(1942); // [{ id: 432, normally }], normally in seconds: about 72 hours
```

The games are asked together: one request here for two games, and one for 500. A game that nothing points to has an empty list.

`sort()` and `limit()` count for each game. This gives the first release of each one:

```ts
const first = await igdb.release_dates
  .select("human")
  .sort("date")
  .limit(1)
  .findByGames([1942, 1020]);
```

`findBy()` does the same with any other relation, such as the studios that Ubisoft owns:

```ts
const studios = await igdb.companies.select("name").findBy("parent", [104]);

studios.get(104); // some 60 companies: Ubisoft Montreal, Ubisoft Annecy…
```

## DLCs, editions and series

`family()` gives every game tied to one, in one request, each with the fields you select:

```ts
const family = await igdb.games.select("name", "cover.image_id").family(1942);

family?.children; // [{ game, relation: "dlc" }, { game, relation: "expansion" }…]
family?.editions; // Game of the Year, Complete, Collector's
family?.bundles; // what it is sold in: The Witcher 3 + Dark Souls III
family?.series; // [{ collection: { id: 62, name: "The Witcher" }, games: […] }]
family?.parent; // null here: a DLC or an edition has its game
```

The game's own fields (`dlcs`, `expansions`, `remakes`) tell less: they have neither its editions nor its mods.

## The games of a series or a studio

```ts
const zelda = await igdb.games.select("name").series(106, { subseries: true });
const fromSoftware = await igdb.games
  .select("name")
  .catalog(1012, { roles: ["developer"] });

zelda[0]; // { game: { id: 1022, name: "The Legend of Zelda" }, collection: {…}, spinoff: false }
fromSoftware[0]; // { game: { id: 7422, name: "King's Field" }, roles: ["developer"], companies: [1012] }
```

Both take an id, from `collections` or from `companies`, and read the whole list from the first game to the last: they refuse `where()`, `sort()` and `limit()`. To add a condition, filter the games instead, with `g.developedBy("FromSoftware")` or `g.collections.named("The Legend of Zelda")`.

A franchise is wider than a series: `g.franchises.named("The Legend of Zelda")` also keeps packs and crossovers.

## All in one answer

A view puts these rows beside each game, under the names you choose:

```ts
const gamePage = igdb.defineView("games", {
  select: ["name", "cover.image_id"],
  with: {
    playtime: igdb.game_time_to_beats.select("normally"),
    characters: igdb.characters.select("name"),
    editions: igdb.games.select("name").linkedBy("version_parent"),
  },
});

const witcher = await gamePage.findById(1942); // one request

witcher?.characters[0]; // { id: 1453, name: "Geralt of Rivia" }
witcher?.editions.length; // 3
```

`linkedBy()` names the field that points to the game, when it is not `game`.

A view reads like a query, with `where()`, `search()`, `sort()`, `limit()` and `withCount()`. A list then takes a second round of requests: the games first, then their rows.

```ts
const known = await gamePage.sort("total_rating_count", "desc").limit(20);
```

## Ids you already have

`expand()` replaces the ids of your own rows with what they stand for:

```ts
const rows = [{ title: "The Witcher 3", platforms: [48, 6] }]; // from your database

const full = await igdb.expand(rows, "platforms", igdb.platforms.select("name"));

full[0]?.platforms; // [{ id: 48, name: "PlayStation 4" }, { id: 6, name: "PC (Microsoft Windows)" }]
```

The short endpoints (platforms, genres, themes) are read whole, once a day: the next calls send nothing.

## Next

- [A game page](display.md): turn these rows into a date, a studio, a playtime
- [Queries](queries.md): the filters and the traps
- [Local copy](local-copy.md): the same rows in your own database
