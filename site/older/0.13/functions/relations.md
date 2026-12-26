# Related games

Editions, DLCs, remakes and franchises, read on the rows you already have. Imported from `igdb-kit/game`.

In the guides: [DLCs, editions and series](/guides/linked-data#dlcs-editions-and-series).

## gameKind()

```ts
gameKind(game)
```

What a game is, for a badge or to sort a list: `main_game`, `bundle`, `edition`, `dlc`, `remake`…

```ts
const game = await igdb.games
  .select("name", ...gameKindFields())
  .findByIdOrThrow(119402);
gameKind(game); // "edition": The Witcher 3 Complete Edition, typed as a bundle
```

A game with a `version_parent` is an `edition` whatever its `game_type`, since IGDB types some
Gold, GOTY and Complete editions as bundles. Otherwise the kind comes from `game_type`; a missing
one, or a type added to IGDB after this version, is `other`.

**Select its fields** with `...gameKindFields()`: `game_type`, `version_parent`.

**Returns** `GameKind`. One of `"edition"`, `"dlc"`, `"expansion"`, `"standalone_expansion"`, `"mod"`, `"episode"`, `"season"`, `"remake"`, `"remaster"`, `"expanded_game"`, `"port"`, `"fork"`, `"pack"`, `"update"`, `"other"`, `"main_game"`, `"bundle"`.

For a label in the visitor's language, use `label("game_types", …)` from `igdb-kit/i18n`, which
has no word for an edition. `parentGame()` gives the game it belongs to.

## parentGame()

```ts
parentGame(game)
```

The game this one belongs to, or null for a standalone game.

```ts
const dlc = await igdb.games
  .select(
    "game_type",
    "parent_game.name",
    "version_parent.name",
    "version_title",
  )
  .findByIdOrThrow(240009);
parentGame(dlc); // { relation: "expansion", game: { id: 119133, name: "Elden Ring" }, title: null }
```

When IGDB sets both, an edition (`version_parent`, as on Witcher 3 Complete Edition) wins over `parent_game` (DLCs, mods, remakes, ports...). A parent deleted from IGDB disappears from an expanded relation, so it reads as no parent.

**Select its fields** with `...parentGameFields(field?, ...more?)`. The fields `parentGame()` and `groupByParent()` read, to spread into `select()`: the parent as an id, or with the fields you name, and the edition's title.

**Returns** `ParentGame | null`:

| Key | Type | |
|---|---|---|
| `relation` | `ParentRelation` | What the game is to its parent. One of `"edition"`, `"dlc"`, `"expansion"`, `"standalone_expansion"`, `"mod"`, `"episode"`, `"season"`, `"remake"`, `"remaster"`, `"expanded_game"`, `"port"`, `"fork"`, `"pack"`, `"update"`, `"other"`. |
| `game` |  | The parent as selected: an id, or an object with the fields selected under it. |
| `title` | `string \| null` | `version_title` of an edition ("Complete Edition"), when selected; `null` when IGDB has none. |

## relatedGames()

```ts
relatedGames(game)
```

The games a game relates to, from its own fields, with no request: its parent, its DLCs, expansions, remakes, remasters and ports, the bundles that contain it.

```ts
const game = await igdb.games
  .select("name", ...relatedGameFields("name"))
  .findByIdOrThrow(1020);
relatedGames(game).expanded_games; // [{ id: 334254, name: "Grand Theft Auto V Enhanced" }]
```

Lists are empty, never undefined. Each is the exact reverse of `parent_game` for one game type,
so a remake lists nothing back: the original lists it in `remakes`.

**Select its fields** with `...relatedGameFields(field?, ...more?)`. The fields `relatedGames()` reads, to spread into `select()`: the related games as ids, or with the fields you name selected on each of them and on the parent.

**Returns** `parent`, as `parentGame()` gives it, and a list for each relation: `dlcs`, `expansions`, `standalone_expansions`, `remakes`, `remasters`, `expanded_games`, `ports`, `forks` and `bundles`.

What the game's fields cannot show: its editions (`version_parent` points the other way, and the
parent rarely lists them), its mods, episodes, seasons, packs and updates, and the content of a
bundle. These need a query of the games that point to it, which `family()` does.

## groupByParent()

```ts
groupByParent(games, { relations? })
```

Groups the editions and ports of a list of games (a company's catalog, search results, a player's library) under their original, with no request.

```ts
const games = await igdb.games
  .select("name", "game_type", "parent_game", "version_parent", "version_title")
  .where((g) => g.developedBy(1012))
  .limit(500);
const { groups } = groupByParent(games);
groups.map((g) => `${g.game.name} (${g.members.length} editions and ports)`);
```

A game whose parent is missing from the list keeps its own group, and the parent's id goes to `missingParents`. Games come once, by id.

| Option | Type | |
|---|---|---|
| `relations?` | `ParentRelation[]` | The relations that put a game in its parent's group. Default `["edition", "port"]`: the Gold and GOTY editions and the ports of a game, which a catalog shows as one entry. Add `"remaster"`, `"expanded_game"`, `"dlc"`... to group those too. |

**Returns** `GroupedGames`:

| Key | Type | |
|---|---|---|
| `groups` | `{ game, members }[]` | One group per original, where the first of its games comes in the list. |
| `missingParents` | `number[]` | Parents that are not in the list, by id: a group whose game is an edition or a port stands for a parent you can load with `findByIds()`, then group again. |

## franchisesOf()

```ts
franchisesOf(game)
```

The franchises of a game, the main one apart.

```ts
const game = await igdb.games
  .select("franchise.name", "franchises.name")
  .findByIdOrThrow(1942);
franchisesOf(game); // { main: { id: 452, name: "The Witcher" }, others: [] }
```

| The Witcher 3: Wild Hunt | Gives | |
|---|---|---|
| `franchise` | empty | IGDB rarely fills it |
| `franchisesOf(game).main?.name` | The Witcher | found in `franchises` |

IGDB rarely sets `franchise`, so reading it alone misses almost every franchise: they are all in `franchises`, the main one too. A franchise is a commercial universe, wider than a series (`collections`): Super Smash Bros. is in the Zelda franchise.

**Select its fields** with `...franchiseFields(field?, ...more?)`. The fields `franchisesOf()` reads, to spread into `select()`: the franchises as ids, or with the fields you name (`franchiseFields("name")`).

**Returns** `GameFranchises`:

| Key | Type | |
|---|---|---|
| `main` | `object \| null` | The main franchise: `franchise`, which IGDB rarely sets, else the game's only franchise. Null when the game has none, or several and none of them is the main one. |
| `others` | `array` | The other franchises, in IGDB's order. |

## duplicateCandidates()

```ts
duplicateCandidates(games, { minScore?, maxGroup?, only? })
```

Pairs of games that are likely the same game entered twice in IGDB, best first, for a person to check.

```ts
const games = await igdb.games
  .select("name", ...duplicateFields())
  .where((g) => g.developedBy("FromSoftware"))
  .limit(500);
duplicateCandidates(games).map((d) => d.games.map((g) => g.name));
// [["King's Field", "King's Field II"]]: score 0.7, by their alternative names
```

No request: pass the games read with `duplicateFields()`. Duplicates lie far apart in IGDB, so
read the whole catalogue with `sync()`. Checked by hand, every pair at 0.85 or more was one game,
and about half of those between 0.7 and 0.85.

Every full game, about 650 pages of 500:

```ts
const games = [];
const pages = igdb.games
  .select(...duplicateFields())
  .where((g) => g.mainGames())
  .sync();
for await (const page of pages) games.push(...page);
duplicateCandidates(games);
```

| Option | Type | |
|---|---|---|
| `minScore?` | `number` | Lowest score returned, 0 to 1. Default 0.7: a name needs the same year, or a platform and a developer, or a store id. |
| `maxGroup?` | `number` | Games sharing one name or store id above this count are left out of that group, since a name such as "Tetris" or "Snake" names many games: default 50. Their other groups still count. The time a group takes grows with the square of its size. |
| `only?` | `number[]` | Only the pairs that hold one of these games, such as the ones added or changed since the last run: the others are still read for their names and ids, and nothing else is compared. |

**Select its fields** with `...duplicateFields()`: `platforms`, `name`, `first_release_date`, `parent_game`, `version_parent`, `remakes`, `remasters`, `ports`, `game_type`, `alternative_names.name`, `involved_companies.company`, `involved_companies.developer`, `websites.url`, `external_games.external_game_source`, `external_games.uid`.

**Returns** `DuplicateCandidate[]`:

| Key | Type | |
|---|---|---|
| `games` | `array` | The two games, the lower id first. |
| `score` | `number` | 0 to 1. A shared name, an alternative name or a store id gives most of it; the same year, a platform and a developer in common raise it; years two or more apart, other products of one store and other developers lower it. A name three games or more share counts for less. |
| `reasons` | `("name" \| "name_without_edition" \| "alternative_name" \| "store_id" \| "year" \| "platforms" \| "developer")[]` | What the two games have in common. |
| `conflicts` | `("year" \| "developer" \| "store" \| "common_name")[]` | What speaks against a duplicate, and lowered the score. |

On 380,000 games it takes about 10 seconds and 1 to 2 GB of memory; without `websites` and
`alternative_names`, about half. Two games pair up when they share a name (compared as
`games.match()` does), a name once the edition label is left out, an alternative name, or a store
id. A port entered as a game of its own comes out too.

Left out: editions, DLCs, bundles and other content; a remake or remaster next to its original;
two of them with different originals, or on other platforms; ports tied to their game
(`parent_game`), so a port entered twice under one game is missed; pairs IGDB already links. A
null field of a local copy reads as missing.
