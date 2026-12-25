---
"igdb-kit": minor
---

`popular()` and `weightedPopular()` with a `where` read less: the twenty most awaited games take four requests, where they took six.

The matching games are counted with the first request, and the pages of the ranking read next are as many as the first one calls for. Games with heavy fields are read once they are ranked, and only those of the page. The answers are the same.
