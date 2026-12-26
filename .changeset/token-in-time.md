---
"igdb-kit": patch
---

A Twitch that does not answer holds a query for 42 seconds, no longer for 84.

`retryTimeoutMs` and `attemptTimeoutMs` now hold for the token as for the query. They did not: with 5 seconds each, a visitor who came while Twitch was silent still waited 84 seconds, and now waits 10. Twitch has 10 seconds to answer, or `attemptTimeoutMs` when it is shorter.

The queries that wait for a token share each try, and the pause after it, 3 seconds at most. When Twitch works again, they leave within these 3 seconds.
