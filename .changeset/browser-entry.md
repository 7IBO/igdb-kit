---
"igdb-kit": minor
---

In a page, `igdb-kit/browser` starts with 28 KB of code, where 0.13 had 34, and `igdb-kit` alone now has 48.

Only `createIGDB({ proxyUrl })` comes from `igdb-kit/browser`. Keep `igdb-kit` for `imageUrl()`, `Platform` and the rest, and on your server. The code of `match()`, `searchAll()`, `popular()`, `releases()` and most methods that send several requests then comes at their first call, 1 to 13 KB, and so does the code for a name in a filter, `developedBy("Nintendo")`.

A page that keeps `igdb-kit` works as before, and has all the code from the start: 14 KB more than with 0.13. The sizes are those of Vite 8, compressed.

On a server that does not bundle its packages, igdb-kit is now 31 files: Node.js takes about 50 ms to load it when it starts, where it took 20.

`igdb-kit/browser` needs a build in several files. Vite, webpack and Turbopack make one by themselves, esbuild and `bun build` with `--splitting`. A site built in one file, a service worker or a web worker of Vite 7 keeps `igdb-kit`.

A page left open while a new version of your site goes online can ask for a file that is gone. igdb-kit asks for it a few times, then the call throws a `NetworkError` that says to reload the page. The first call of such a method can also send one request more: the other queries of that moment do not wait long for its code.
