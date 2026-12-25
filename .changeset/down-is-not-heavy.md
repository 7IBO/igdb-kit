---
"igdb-kit": patch
---

When IGDB is down, long lists fail as soon as any other query, and stop multiplying the requests.

`findByIds()`, `iterate()`, `sync()`, `findByExternalIds()` and `findByGames()` read again in halves a page that takes too long. When IGDB did not answer at all, each half waited in turn: 500 games asked for by id took 225 seconds and 23 requests to fail. They now take 90 seconds and 2 requests, as any query does.

After a page that times out, igdb-kit asks for one row. If it gets it, the page is too heavy, and is read in halves as before: from 100 rows when IGDB said nothing within `attemptTimeoutMs`, whatever its size when it said that it gave up. If not, IGDB is down, and the call fails once `retryTimeoutMs` has passed.
