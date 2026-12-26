---
"igdb-kit": minor
---

In a browser, a page starts with 30 KB of igdb-kit instead of 35.

The code of `match()`, `searchAll()`, `popular()`, `releases()` and most methods that send several requests is now in files of its own, which the browser downloads at their first call: 1 to 10 KB, once. Vite, webpack and Turbopack write these files beside yours, with nothing to set. The sizes are those of Vite, compressed.

A page left open while you put a new version of your site online can ask for a file that is no longer there. The method then throws a `NetworkError` that says to reload the page; the queries go on working.
