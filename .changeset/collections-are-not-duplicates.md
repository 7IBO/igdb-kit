---
"igdb-kit": patch
---

`duplicateCandidates()` no longer pairs games by a store page that three or more of them share under different names.

Such a page is most often a collection: several old games sold as one on Steam, or the stories of one phone app. Each pair of its games scored up to 1. Its id now counts only for two games that also share a name. On the whole of IGDB, 373 of the 1,101 pairs at 0.85 or more came from such pages. Of the 728 left at that score, 80 were checked by hand: 65 are one game entered twice, 7 are two different games and 8 are doubtful. A game and its sequel can still pair when only those two share a page: Wing Commander and Wing Commander II, sold together on GOG, score 0.9. Look at a pair before you merge it.
