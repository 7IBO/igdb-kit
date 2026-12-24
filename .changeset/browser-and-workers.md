---
"igdb-kit": patch
---

The client works in a browser, through a proxy, and on Cloudflare Workers.

Both refused its requests with "Illegal invocation", because it called their `fetch` as a method of its own object. On Workers, each client now has its own queue too: a request there cannot wait for another one's, so create the client inside the request, as the [guide](https://igdb-kit.7ibo.dev/guides/production#serverless) shows.
