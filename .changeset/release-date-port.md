---
"igdb-kit": patch
---

`releaseDate()` with a locale or a region no longer gives the date of a later port.

A region's own date came first whatever its platform. Hades, out on PC in September 2020, showed March 2021 to a French visitor: its date on the Switch in Europe. The worldwide date now wins when the region's comes more than 90 days after it, or when its platform came later in every region. A launch that reached the region later keeps its own date: March 9, 2012 in Europe for Mass Effect 3. With `platform`, nothing changes.
