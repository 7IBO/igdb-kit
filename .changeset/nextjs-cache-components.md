---
"igdb-kit": patch
---

A query outside `"use cache"` no longer blocks a page of Next.js 16 with Cache Components.

Next.js prepares pages ahead of their visits, in `next build`, `next start` and `next dev`, and answers no `fetch` made there. The query was retried for 30 s, a visitor's identical query waited with it and failed too, and a cached function sent in the same batch kept the page from ever being ready. Such a query now waits as Next.js's own `fetch` does, apart from the others: no request, no token, no place in the rate limit. `await connection()` before a query is not needed any more.
