---
"igdb-kit": minor
---

Through `igdbProxy()`, the browser gives up as soon as your server has, instead of starting again.

When IGDB was down, your server tried for 30 seconds, then the browser asked it again: a visitor waited about 75 seconds, for 26 requests to IGDB. They now wait 27, for 10. When IGDB did not answer at all, they waited 90 seconds, and now wait 45. The browser still tries again when it cannot connect to your server, or gets a page of your host's in its place. It no longer does after 45 seconds without an answer.

To give up sooner, give `retryTimeoutMs` and `attemptTimeoutMs` to both clients: with 5 seconds each, a query gives up within 5 seconds. A long list, or a batch with a query that IGDB fails on, can take 10 to 15: igdb-kit asks for it again in smaller parts.

When your server gives up on a long page of `findByIds()`, `iterate()` or `sync()` because IGDB takes too long to build it, the browser now asks for it in two halves. It used to fail.

The failures of the proxy itself now have the status 503: [Cloudflare puts its own page in place of a 502](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-502-504/), so the browser could not read why it failed. When Twitch refused your key, for one, it tried again for 27 seconds, then gave no reason.

What IGDB did not write, such as the page of a server in between, no longer reaches the browser: the proxy says what happened in its own words, an `authorize()` that throws included.

Both ends need this version: with an older one on either side, most waits stay as they were.

Breaking changes:

- `igdbProxy()` answered 502 when it could not reach IGDB, or when IGDB or Twitch refused its key; it now answers 503. Change the alerts and the code that look for a 502.
