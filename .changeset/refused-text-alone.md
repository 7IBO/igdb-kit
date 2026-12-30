---
"igdb-kit": patch
---

A text that IGDB's firewall refuses, such as `<svg>`, now fails alone: the queries sent with it are answered.

IGDB answers 403 to a query that holds a text such as `<svg>`, `onclick=` or `../`, which it takes for an attack. igdb-kit took this 403 for a refused key. It threw an `AuthError`, called `onAuthError`, and failed every query of the same request, those of other visitors included.

After a 403 that gives no reason, igdb-kit now asks for one row of the endpoint. If the row comes, the key is fine: the query throws a `QueryError` whose `status` is 403 and whose message says why, and the other queries of its request are sent again without it. For the next ten seconds, a query that holds such a text goes alone, after all the others, so someone who sends hundreds of them does not hold up the rest. If the row is refused too, the key is wrong: the query throws an `AuthError` and `onAuthError` is called, as before.

A page that goes through `igdbProxy()` gets the same `QueryError`. `searchAll()` sends the words of a text without these signs, except with `order: "igdb"`, which sends it as typed.
