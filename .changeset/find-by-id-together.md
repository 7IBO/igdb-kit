---
"igdb-kit": minor
---

Several `findById()` started together become one query: a page of sixty cards takes one request, where it took six.

Each card of a page asks for its own game: igdb-kit already put ten of these queries in a request, and now asks for all the ids at once, up to 500. It joins the queries on one endpoint with the same fields and the same `where`, and each caller gets its own row, or `null`. `findByIds()` calls join too. A query with `search()` or `named()`, `multiquery: false` and a request alone with `batch: false` go as before.

When IGDB does not answer, the rows asked for by id are tried again as they are, and in halves only when they should weigh 1 MB or more. The sixty cards then fail after 30 seconds, where they took 87.

`findById()` with an id above 2,147,483,647, which IGDB refuses, gives `null`.
