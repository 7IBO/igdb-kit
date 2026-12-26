---
"igdb-kit": minor
---

A page that imports `igdb-kit/browser` starts with 29 KB of igdb-kit instead of 48.

It exports all that `igdb-kit` does, with a `createIGDB({ proxyUrl })` made for a page. Change the import in the files that the browser gets, and keep `igdb-kit` on your server. The code of `match()`, `searchAll()`, `popular()`, `releases()` and most methods that send several requests then comes at their first call, once: 1 to 13 KB.

A page that keeps `igdb-kit` has all the code from the start, and that code grew: 48 KB, where 0.13.1 had 35. The sizes are those of Vite, compressed.

`igdb-kit/browser` needs a build in several files, which Vite, webpack and Turbopack make by themselves. A site built in one file, a service worker or a web worker of Vite 7 keeps `igdb-kit`.

A page left open while a new version of your site goes online can ask for a file that is gone. igdb-kit asks for it again for 3.5 seconds, then the call throws a `NetworkError` that says to reload the page. The first call of such a method can also send one request more: the other queries of that moment do not wait for its code.
