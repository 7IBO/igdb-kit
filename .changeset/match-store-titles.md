---
"igdb-kit": minor
---

`match()` finds more games by their store title, takes the wrong one half as often, and asks IGDB half as much.

Of 660 titles from eight stores, 631 lead to their game, where 567 did, and 8 to another one, where 18 did. The title is read as a store writes it: “It Takes Two - Digital Version”, “Minecraft for Windows 10”, “Forza Horizon 5 Édition Standard”, two names in one (“Resident Evil 5 / Biohazard 5”), a year at the end (“DOOM (2016)”), and accents left out (“Pokemon Ecarlate”).

From a score of 0.9 on, the title is the game's: use 0.9 where you kept 0.95 and more. A name with a store's label, such as “PS5 Version”, scores 0.98 where it scored 0.95, and a name with an edition still scores 0.95. A DLC or a season pass that IGDB lacks gives nothing, where it could give its game.

A title takes one request, and a second one when no game reaches 0.9. Titles asked for at the same time share them: sixty take 22 requests and 6 seconds, where they took 109 and 28.
