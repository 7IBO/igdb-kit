---
"igdb-kit": minor
---

A wrong query rejects when you await it, instead of throwing as you write it: one `.catch()` gets every error.

`igdb.games.limit(Number(size)).then(show).catch(fail)` threw out of the reach of its `.catch()` when `size` was no number, which can stop a server. The same went for a wrong field, sort or id. Nothing is sent, as before.

Breaking changes:

- A `try` around the writing of a query alone no longer gets its error: put the `await` inside. `toApicalypse()` and `defineView()`, which give no promise, still throw at once.
