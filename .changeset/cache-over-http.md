---
"igdb-kit": patch
---

`cache()` works in a page opened over http, where it threw: a phone that opens the site of your computer, for example.

A browser gives such a page no `crypto.subtle`, except on localhost. igdb-kit makes the keys of its cache with it, so `cache()`, `expand()` and a name in a filter threw `Cannot read properties of undefined`.
