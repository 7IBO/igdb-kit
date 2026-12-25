---
"igdb-kit": minor
---

`releases()` and `findByExternalIds()` take one request where they took two or more, and `releases()` gives a whole year of one publisher.

IGDB now filters the release dates and the store products by their game, and sends the game with each one. A month on PlayStation 5 is one request, and the games rated 80 or more of a month, with all their fields, are two, where they were twelve. The games are read in a second request when their fields are heavy, or when the `where` goes two relations away, as `g.involved_companies.company.country` does.

`maxRows` counts the dates of the games that match, and no longer every date of the window: `publishedBy("Nintendo")` over 2025 reads 56 dates, where it threw at 47,000. A store id with several products gives the first game that passes the `where`: it was missing when the first product's game did not.
