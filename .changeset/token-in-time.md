---
"igdb-kit": patch
---

A Twitch that does not answer holds a query for 42 seconds, no longer for 84.

`retryTimeoutMs` and `attemptTimeoutMs` now hold for the token as for the query. They did not: with 5 seconds each, a visitor who came while Twitch was silent still waited 84 seconds, and now waits 10. Twitch has 10 seconds to answer, or `attemptTimeoutMs` when it is shorter.

The queries that wait for a token share each try and the pause after it, which is 3 seconds at most: they leave soon after Twitch works again. Servers that share a token store read it again after each pause, and use the token that one of them got.

`hooks.onRetry` is now called at each failed try of the token: about three times as often while Twitch is down.
