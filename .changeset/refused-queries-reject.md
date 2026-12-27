---
"igdb-kit": minor
---

A wrong query rejects when you await it, instead of throwing as you write it: one `.catch()` gets every error.

`igdb.games.limit(Number(size)).then(show).catch(fail)` threw before its `.catch()` was attached when `size` was not a number, which can stop a server. The same went for a wrong field, sort or id. Nothing is sent, as before. In a `batch()`, a wrong field, value, sort or limit stops the other queries too.

Breaking changes:

- Put the `await` inside the `try`: a wrong query now fails there. `toApicalypse()`, `defineView()` and `defineSelection()`, which give no promise, still throw at once.
