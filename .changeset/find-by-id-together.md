---
"igdb-kit": minor
---

Several `findById()` started together become one query: a page of sixty cards takes one request, where it took six.

Each card of a page asks for its own game: igdb-kit already put ten of these queries in a request, and now asks for all the ids at once, up to 500. It joins queries on the same endpoint with the same fields, and each caller gets its own row, or `null`. `findByIds()` calls join too. A query with `search()` or `named()`, `multiquery: false` and a request alone with `batch: false` go as before.
