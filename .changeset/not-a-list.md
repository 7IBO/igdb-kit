---
"igdb-kit": patch
---

An answer that is not a list of rows throws an `IGDBError`, and `cache()` never keeps it.

A proxy or a gateway can say 200 with a page of its own. `findById()` then gave `null`, or the query failed later on `Cannot read properties of undefined`.
