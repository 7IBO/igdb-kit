---
"igdb-kit": minor
---

A page that takes `createIGDB()` from `igdb-kit/browser` starts with 28 KB of igdb-kit instead of 48.

Only `createIGDB({ proxyUrl })` comes from it. Keep `igdb-kit` for `imageUrl()`, `Platform` and the rest, and on your server. The code of `match()`, `searchAll()`, `popular()`, `releases()` and most methods that send several requests then comes at their first call, 1 to 13 KB, and so does the code for a name in a filter, `developedBy("Nintendo")`.

A page that keeps `igdb-kit` has all the code from the start, and that code grew: 48 KB, where 0.13.1 had 34. The sizes are those of Vite 8, compressed.

`igdb-kit/browser` needs a build in several files. Vite, webpack and Turbopack make one by themselves, esbuild and `bun build` with `--splitting`. A site built in one file, a service worker or a web worker of Vite 7 keeps `igdb-kit`.

A page left open while a new version of your site goes online can ask for a file that is gone. igdb-kit asks for it a few times, then the call throws a `NetworkError` that says to reload the page. The first call of such a method can also send one request more: the other queries of that moment do not wait long for its code.
