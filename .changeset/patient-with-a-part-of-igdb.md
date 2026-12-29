---
"igdb-kit": patch
---

With a longer `retryTimeoutMs`, a query waits longer for a part of IGDB that is down.

When IGDB fails on a query and answers others, the query can be wrong, or a part of IGDB can be down. igdb-kit threw a `QueryError` after 10 to 20 seconds, even with `retryTimeoutMs: 300_000`: a nightly copy stopped where it was meant to wait. The query is now refused once six tries have failed and a third of `retryTimeoutMs` has passed. By default, that is still 10 to 20 seconds.
