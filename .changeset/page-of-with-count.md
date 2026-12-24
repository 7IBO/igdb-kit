---
"igdb-kit": minor
---

`withCount()` also returns where its page stands: `offset`, `limit` and `hasMore`.

Beside `data` and `total`, they let a list show "21–40 of 1,234" and a next button without recomputing them. `hasMore` is `offset + limit < total`: it counts the rows asked for, since IGDB leaves some pages of a search short before the last one. The new type is `CountedPage<R>`; views' `withCount()` returns it too.
