---
"igdb-kit": minor
---

Through `igdbProxy()`, the browser gives up as soon as your server has, instead of starting again.

When IGDB was down, your server tried for 30 seconds, then the browser asked it again: a visitor waited 80 seconds, for about 30 requests to IGDB. They now wait 25, for 9. `retryTimeoutMs` and `attemptTimeoutMs` on the client of your server are enough. The browser still tries again when it cannot reach your server.

A page of `findByIds()`, `iterate()` or `sync()` that IGDB is too slow to build is read in halves in the browser too, as soon as your server says so.

The failures of the proxy itself now have the status 503: [Cloudflare puts its own page in place of a 502](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-502-504/), and the browser no longer read why. A key that Twitch refuses, for one, was tried again for 26 seconds before it failed without a reason.

Breaking changes:

- `igdbProxy()` answered 502 when it could not reach IGDB, or when IGDB or Twitch refused its key; it now answers 503. Change the alerts and the code that look for a 502.
