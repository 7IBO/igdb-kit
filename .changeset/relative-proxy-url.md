---
"igdb-kit": patch
---

A relative `proxyUrl` used on a server fails at once and says why, instead of after 27 seconds.

`createIGDB({ proxyUrl: "/api/igdb" })` works in a page, which completes the address. In a component that Next.js also renders on the server, nothing does. The error now says to give the whole address there, or to use a client that holds the key.

An address without its `https://` or its host fails at once too, in a page as on a server: `api.igdb.com/v4` as `baseUrl`, `localhost:3000/api` or `https://` as `proxyUrl`.
