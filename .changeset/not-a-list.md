---
"igdb-kit": patch
---

An answer that is not a list of rows, nor a count for `count()`, throws an `IGDBError`, and no cache keeps it.

A gateway between your server and IGDB can say 200 with a message of its own. `findById()` then gave `null`, `count()` gave `undefined`, or the query failed later on `Cannot read properties of undefined`. `cache()` and the `cacheTtlMs` of `igdbProxy()` then gave that message again until it expired.
