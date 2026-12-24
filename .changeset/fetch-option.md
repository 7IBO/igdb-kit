---
"igdb-kit": patch
---

The `fetch` option takes any function called with an address and its options.

It was typed as the platform's own `fetch`: on Bun, whose `fetch` also has `preconnect()`, a plain wrapper was a type error. One that takes `(url: string, init)` and one that takes what `fetch` takes both fit.
