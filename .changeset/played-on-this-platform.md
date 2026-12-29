---
"igdb-kit": minor
---

`playableTogether()` and `multiplayer()` no longer give a game players on a platform it never came out on.

One row of `multiplayer_modes` in six names no platform. It was read as true on every one: four players on a Switch gave 2,155 games, Donkey Kong 64 among them. Such a row now counts for the platforms of its game alone, and the filter gives 536.

Breaking changes:

- `g.playableTogether({ platforms })` gives fewer games. A game whose row names no platform, and that has none itself, is left out too.
- `multiplayer(game, platform)` reads `platforms`: add it to the `select()`, or write `...multiplayerFields()`, which holds it. The answer is `null` for a platform that neither a row nor the game names.
