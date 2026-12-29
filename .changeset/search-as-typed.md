---
"igdb-kit": minor
---

`searchAll()` finds what is being typed, puts the games people look for first, and takes one request.

It reads the names themselves. It asked IGDB's `search` before, which waits for whole words, gives the rows added last, and lacks some titles in other languages. “cyberpu” now finds Cyberpunk 2077, and “witcher3”, “dont starve” and “pokemon ecarlate” find their games, where they found nothing. Of 99 known games typed up to 60% of their name, 93 are in the first five hits, where 55 were.

How well a name answers the text and how known the game is count together: “souls” gives Dark Souls III before the games called Souls. `order: "igdb"` keeps IGDB's own order and its own words.

A common word such as “super” took four requests, and takes one. A second one leaves when no name holds every word (“zelda botw”), and one more for a heavy selection: a `*`, the games of a series, or fields that cross more than five relations in all (two for `involved_companies.company.name`). On thirty common texts, the median answer takes 0.30 second where it took 0.20, and the slowest 0.48 where it took 0.92.

`where: { game: … }` takes `g.mainGames()`, `g.developedBy()` and `g.supportsLanguage()` too. `maxRows` is deprecated and does nothing.

Breaking changes:

- The list is another one, in another order: “zelda” gave Zelda, Zelda II and Zelda: The Wand of Gamelon first, and now gives Breath of the Wild, Ocarina of Time and A Link to the Past. No option gives the former order back.
- Only a hit found by another of its names has an `alternative_name`. With `order: "igdb"`, every hit that has other names keeps it.
- `alternativeTitles: false` finds a game by its own name alone: “gta 5” no longer finds Grand Theft Auto V. Remove it if you had it to save a request: the other titles are read in the same one.
- `ne()` and `notIn()` in `where.game` keep the games whose field is empty, as they do in `igdb.games.where()`.
- `order: "igdb"` refuses a `where.game` that reaches two relations away, such as `g.involved_companies.company.country`: IGDB found few of its games, or none. Leave `order` out.
- Behind `igdbProxy({ endpoints })`, let through `games`, `alternative_names`, `game_localizations` and `search`, and for the other kinds `characters`, `collections`, `platforms` and `themes`. Leave `maxLimit` out: under 500, a text takes several requests.
