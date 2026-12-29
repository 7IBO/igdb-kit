---
"igdb-kit": patch
---

`duplicateCandidates()` no longer takes the games of one collection for duplicates.

Games sold on one page of a store, such as a collection on Steam, share its id, and each pair of them scored up to 1. An id that three games or more share now counts beside a name only. On the whole of IGDB, 377 of the 1,101 pairs at 0.85 or more were such games: 724 are left, and nine in ten of those checked by hand are one game entered twice.
