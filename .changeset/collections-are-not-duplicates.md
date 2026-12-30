---
"igdb-kit": patch
---

`duplicateCandidates()` no longer pairs games by a store page that games of three names or more share.

Such a page is most often a collection: several old games sold as one on Steam, or the stories of one phone app. Each pair of its games scored up to 1. Its id now counts only for two games that also share a name. On the whole of IGDB, 373 of the 1,101 pairs at 0.85 or more came from such pages. 728 are left: of 80 checked by hand, 65 are one game entered twice, 7 are two games and 8 are doubtful. A game and its sequel sold on one page, such as Wing Commander on GOG, still score 0.9: look at a pair before you merge it.
