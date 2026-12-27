---
"igdb-kit": patch
---

Two identical queries sent at the same time each get rows of their own, where they got the same ones.

They still share one request. On a server that answers two visitors at once, what your code wrote on a row for the first, such as “already in your list”, was on the row of the second too. The first caller gets the rows as they came, and every other one a copy: about 1 ms for 500 games with the fields of a card.
