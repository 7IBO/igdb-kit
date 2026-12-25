---
"igdb-kit": minor
---

`popular()` and `weightedPopular()` with a `where` read less: the twenty most awaited games take four requests, where they took six.

The matching games are counted with the first request, and the pages of the ranking read next are as many as the first one calls for. When 500 games match or fewer, two requests are enough, or three when their fields are heavy: such games are read once they are ranked, and only those of the page.

The rankings are the same, but for games with equal values: they now come in the order of their ids.
