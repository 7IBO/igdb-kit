---
"igdb-kit": minor
---

`searchAll()` finds what is being typed, puts the games people look for first, and takes one request.

It reads the names themselves. IGDB's `search`, which it asked before, waits for whole words, wants every accent and gives the rows added last. “cyberpu” now finds Cyberpunk 2077, “pokemon ecarlate” finds Pokémon Scarlet, “gta 5” and “witcher3” find their game. Of 99 known games typed up to 60% of their name, 93 are in the first five hits, where 55 were.

The names that answer the text best come first, then the best known: “souls” gives Dark Souls III before the games called Souls, which nobody rated. `order: "igdb"` keeps IGDB's own order and its own words.

A common word such as “super” took four or five requests, and takes one. A second one leaves when no name holds every word, as for “zelda botw”, or when the fields you select are heavy. The median search of games takes 0.27 second where it took 0.20, and the slowest tenth starts at 0.30 where it started at 0.38.

`where: { game: … }` takes the filters by name, as in `(g) => g.platforms.named("Switch")`. `matched` is `"name"` as soon as the name answers the text. `maxRows` no longer does anything.

Behind `igdbProxy({ endpoints })`, let `games`, `alternative_names` and `game_localizations` through, with `characters`, `collections`, `platforms` and `themes` for the other kinds: `search` alone was enough before.
