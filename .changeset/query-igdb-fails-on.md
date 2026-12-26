---
"igdb-kit": minor
---

A query that IGDB fails on is refused in 10 to 20 seconds, and the queries sent with it are answered.

A text in a list of numbers, `where platforms = ("167")`, gets the same 500 as when IGDB is down. igdb-kit sent it again for 27 seconds, and the queries grouped with it failed too. Among ten, the nine others are now answered in about 3 seconds. Finding the wrong one takes about 20 requests, twice as many as before.

After such a 500, igdb-kit asks for one row of the same table. If the row comes and the query still fails, six times in a row, the query is at fault: it throws a `QueryError` that says so, a 400 through `igdbProxy()`. Otherwise IGDB is down, and igdb-kit tries again until `retryTimeoutMs`.

The methods of a field refuse such a value before it leaves: this is for `where()` written as a text, and for `raw()`.

Breaking changes:

- While IGDB answered 500 to every query, yours threw a `QueryError`; it now throws a `NetworkError`, as for IGDB's other failures. So does a query that IGDB fails on when `retryTimeoutMs` is too short for the six tries, which can take 20 seconds: its message names both causes. Where your code handles an outage, look for a `NetworkError`.
