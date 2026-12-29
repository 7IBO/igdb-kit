---
"igdb-kit": minor
---

`playableTogether()` with a platform leaves out the games that are not on it.

One row of `multiplayer_modes` in six names no platform. It was read as true on every one: four players on a Switch gave 2,155 games, Donkey Kong 64 among them. It now counts for the platforms of its game, and the filter gives 536.

Breaking changes:

- `g.playableTogether({ platforms })` gives fewer games: a game with no platform named, on its row or in its own `platforms`, is left out too.
