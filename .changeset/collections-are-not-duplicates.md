---
"igdb-kit": patch
---

`duplicateCandidates()` no longer pairs games by a store page that games of three names or more share.

Such a page is most often a collection: several old games sold as one on Steam, or the stories of one phone app. Each pair of its games scored up to 1. Its id now counts only for two games that also share a name. On the whole of IGDB, 373 of the 1,101 pairs at 0.85 or more came from such pages: 728 are left, and nine in ten of those checked by hand are one game entered twice.
