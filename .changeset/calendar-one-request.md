---
"igdb-kit": minor
---

`releases()` and `findByExternalIds()` take one request where they took two or more, and `releases()` gives a whole year of one publisher.

IGDB now filters the release dates and the store products by their game, and sends the game with each one. A month on PlayStation 5 is one request, and the games rated 80 or more of a month, with all their fields, are two, where they were twelve. The games still come in a second request when their fields are heavy, with an `exclude()`, and when the `where` goes two relations away, as `g.involved_companies.company.country` does, or is longer than 2,000 characters.

`maxRows` counts the dates of the games that match, and no longer every date of the window: `publishedBy("Nintendo")` over 2025 reads 56 dates, where it threw at 47,000. Only a `where` that goes two relations away, or that long, still counts them all.

A store id with several products gives the first game that passes the `where`: it was missing when the first product's game did not.

Breaking changes:

- `releases()` with a company that IGDB does not know gives a `NotFoundError` whatever the window. The list was empty when no game came out in it.
