---
"igdb-kit": minor
---

`named()` and `developedBy()` find a name whatever its accents, and suggest the closest one when it has a typing mistake.

`developedBy("Eidos Montreal")` counts 51 games, where it counted 1: IGDB holds this studio twice, with the accent and without. `g.collections.named("pokemon")` finds the 112 games of Pokémon, where it found none.

A name that no row has gets the closest ones, and so does its first word alone: `No company named "Betesda". Did you mean "Bethesda Softworks" or "Bethesda Game Studios"?`. Only the names that held the whole text were listed, so a typing mistake got no suggestion. Of several wrong names, each has its own, five at most, and `suggestions` holds them all.

A field gets one too: `Unknown field "naem" on Game. Did you mean "name"?`.

Breaking changes:

- `developedBy("Ubisoft%")` throws a `NotFoundError`. `%` and `_` stood there for any letters, by accident: ask `companies` for the names that `startsWith("Ubisoft")`, then pass their ids.
- A name that 500 rows or more have throws a `QueryError`, where only the first 500 counted: `g.videos.named("Trailer")` gave 482 games of 64,778. Compare the text: `g.videos.name.eq("Trailer", { caseSensitive: false })`.
- `developedBy("")` throws a `QueryError` as you write the query, where running it threw a `NotFoundError`.
