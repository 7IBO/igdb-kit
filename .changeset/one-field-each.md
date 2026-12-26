---
"igdb-kit": patch
---

Several fields in one text, or a direction beside its field, say how to write them apart.

`select("name, rating")` and `sort("rating desc")` are how Apicalypse says it, and igdb-kit answered `Unknown field "name, rating" on Game`. It now says `select() takes each field apart: select("name", "rating")`, and `sort() takes the direction apart: sort("rating", "desc")`.

An id alone where a list goes says so: `findByIds(5)` gives `Expected a list of ids, got 5`, where it gave `ids.map is not a function`.
