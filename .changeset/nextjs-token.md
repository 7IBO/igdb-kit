---
"igdb-kit": patch
---

`next build` no longer keeps the Twitch token in its cache on disk.

In an app where the client is imported lazily, Next.js had already replaced `fetch` by its own: the token was written in `.next/cache`, and the next build used it again whatever was left of its life. It is now asked outside that cache. The `fetch` you give the client, if any, still asks for it.
