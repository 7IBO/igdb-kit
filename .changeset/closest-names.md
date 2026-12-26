---
"igdb-kit": minor
---

`named()` and `developedBy()` find a name whatever its accents, and suggest the closest one when it has a typing mistake.

`developedBy("Eidos Montreal")` counts 51 games, where it counted 1: IGDB holds this studio twice, with the accent and without. `g.collections.named("pokemon")` finds the 112 games of Pokémon, where it found none.

`No franchise named "The Witchr"` now ends with `Did you mean "The Witcher"?`. Only the names that held the whole text were listed, so a typing mistake got no suggestion. `suggestions` still holds five names at most, and the closest comes first.

A field gets one too: `Unknown field "naem" on Game. Did you mean "name"?`.
