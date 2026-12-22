---
"igdb-kit": minor
---

`withCount()` also returns where its page stands: `offset`, `limit` and `hasMore` (`offset + data.length < total`), beside `data` and `total`, so a list can show « 21–40 of 1,234 » and a next button without recomputing them. The new type is `CountedPage<R>`; views' `withCount()` returns it too.
