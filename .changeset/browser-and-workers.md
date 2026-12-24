---
"igdb-kit": patch
---

The client now works in a browser, through a proxy, and on Cloudflare Workers, where every request failed.

Both refused its requests with "Illegal invocation", because it called their `fetch` as a method of its own object: a `fetch` option given to work around it can go. On Workers, each client now has its own queue too, since a request there cannot wait for another one's. Create the client inside the request, as the [guide](https://igdb-kit.7ibo.dev/guides/production#serverless) shows, and a `redisLimiter()` there too to share the 4 requests a second.
