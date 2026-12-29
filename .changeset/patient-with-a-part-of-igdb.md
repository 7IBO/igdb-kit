---
"igdb-kit": patch
---

A part of IGDB that is down no longer makes igdb-kit refuse a query built with its methods.

When IGDB fails on a query and answers others, the query can be wrong, or a part of IGDB can be down. igdb-kit took it for wrong within 20 seconds, even with `retryTimeoutMs: 300_000`: a nightly copy stopped where it was meant to wait. The methods of a field already refuse what IGDB cannot read, so their queries are now sent again for the whole of `retryTimeoutMs`, then end in a `NetworkError`.

A filter written as a text in `where()`, a `raw()` query, and every query that a page sends through `igdbProxy()` can be wrong all the same: the proxy receives a text, whatever wrote it. They are refused once IGDB has failed on them six times in a row, for a third of `retryTimeoutMs`, 30 seconds at most. By default that takes 10 to 20 seconds, where it could take 4.
