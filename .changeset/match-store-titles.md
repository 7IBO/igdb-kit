---
"igdb-kit": minor
---

`match()` finds more games by their store title, takes the wrong one half as often, and asks IGDB half as much.

Of 660 titles from six stores, 630 lead to their game, where 567 did, and 8 to another one, where 18 did. A title is read as a store writes it: “It Takes Two - Digital Version”, “Minecraft for Windows 10”, “Forza Horizon 5 Édition Standard”, two names in one (“Resident Evil 5 / Biohazard 5”), a year (“DOOM (2016)”, “God of War (2005) - Gold Edition”), or accents left out (“Pokemon Ecarlate”).

From a score of 0.9 on, the title is the game's: 596 of the 660 are right, and 3 wrong. The 0.95 that the guide gave until now still works, with five games fewer.

A title takes one request, a second one when no game reaches 0.9, and one more when the query selects a field that it does not compare, such as a cover. A `where` is asked with the title, where it took a request of its own. Titles asked for at the same time share them: sixty take 22 requests and 6 seconds, where they took 109 and 28. `cache()` keeps everything a title asks for: the same title a second time took one more request, and takes none.

Breaking changes:

- Once a game reaches 0.9, only the games with that very title come: `match({ name: "Hitman" })` gives the two called Hitman, where it gave five. To let a person choose, use `searchAll()`; for the editions of a game, ask `family()`.
