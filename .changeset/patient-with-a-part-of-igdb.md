---
"igdb-kit": patch
---

A part of IGDB that is down no longer makes igdb-kit refuse a query built with its methods.

When IGDB fails on a query and answers others, the query can be wrong, or a part of IGDB can be down. igdb-kit took it for wrong within 20 seconds, even with `retryTimeoutMs: 300_000`: a nightly copy stopped where it was meant to wait. The methods of a field already refuse what IGDB cannot read, so their queries are now sent again for the whole of `retryTimeoutMs`, then end in a `NetworkError`.

A filter written as a text, in `where()`, in `raw()` or in a query that comes through `igdbProxy()`, can be wrong all the same. It is refused once IGDB has failed on it six times in a row, for a third of `retryTimeoutMs` or 30 seconds. By default that takes 10 to 20 seconds, where it could take 4.
