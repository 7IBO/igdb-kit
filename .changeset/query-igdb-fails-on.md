---
"igdb-kit": patch
---

A query that IGDB fails on each time is refused in 2 seconds, and the queries sent with it succeed.

A text in a list of numbers, `where platforms = ("167")`, gets the same 500 as when IGDB is down. igdb-kit sent it again for about 27 seconds, and the queries grouped with it failed too.

After such a 500, igdb-kit now asks for one row. If IGDB gives it, three times out of three, the query is at fault: it throws a `QueryError` that says so, a 400 through `igdbProxy()`. If not, IGDB is down, and the query throws a `NetworkError`, no longer `Invalid query`.

The methods of a field refuse such a value before it leaves: this is for `where()` written as a text, and for `raw()`.
