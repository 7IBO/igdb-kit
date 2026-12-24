---
"igdb-kit": patch
---

`releaseDate()` with a locale or a region gives the worldwide launch rather than the date of a later port.

A region's own date came first whatever its platform. The Witcher 2, out on PC in May 2011, showed April 2012 to a French visitor: its date on the Xbox 360 in Europe. The worldwide date of another platform now wins when the region's platform came more than two weeks later everywhere, or when the region's date comes more than 90 days later. Japan, China, Korea and Asia, where games often launch months later, keep theirs in that second case. A region's TBD gives way to a worldwide date, in `releasesByPlatform()` too.

Behavior change: such a date now has `match: "worldwide"`, where it had `"exact"`. A launch a few days later keeps its own: March 9, 2012 in Europe for Mass Effect 3. For the region's own date whatever the platform, use `regionalReleases()`.
