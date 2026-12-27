---
"igdb-kit": minor
---

`named()` and `developedBy()` find a name whatever its accents, and suggest the closest one when it has a typing mistake.

`developedBy("Eidos Montreal")` counts 51 games, where it counted 1: IGDB holds this studio twice, with the accent and without. `g.collections.named("pokemon")` finds the 112 games of Pokémon, where it found none.

A wrong name gets the closest ones, even when it is only the first word of a longer one: `No company named "Betesda". Did you mean "Bethesda Softworks" or "Bethesda Game Studios"?`. A typing mistake got none before. Of several wrong names, each has its own, five at most, and `suggestions` holds them all.

A field gets one too: `Unknown field "naem" on Game. Did you mean "name"?`.

Breaking changes:

- `developedBy("Ubisoft%")` gives a `NotFoundError`. `%` and `_` stood there for any characters, by accident. Ask for the companies, then for their games:

  ```ts
  const studios = await igdb.companies
    .select("name")
    .where((c) => c.name.startsWith("Ubisoft"))
    .limit(500);
  const ids = studios.map((studio) => studio.id);
  const games = await igdb.games.select("name").where((g) => g.developedBy(...ids));
  ```

- A name that 500 rows or more have gives a `QueryError`, where only the first 500 counted: `g.videos.named("Trailer")` gave 482 games of 64,778. Compare the text: `g.videos.name.eq("Trailer", { caseSensitive: false })`.
- `developedBy("")` and `publishedBy("")` give a `QueryError`, where they gave a `NotFoundError`.
