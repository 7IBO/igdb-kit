---
"igdb-kit": patch
---

Filters IGDB refused, or answered wrong, are written in the form it takes:

- `in()` and `notIn()` on `rating`, `aggregated_rating` and `total_rating`: IGDB answered a list of them with an SQL error, after retries;
- `eq()` and `ne()` on `checksum`, refused on every endpoint;
- `any()` on `characters.akas` matched nothing, and `none()` left nothing out.

What IGDB takes in no form throws a `QueryError` before the request: a decimal in a filter (`rating.gte(89.5)`), a part of a checksum, and a comparison on `popularity_primitives.value`, which only sorts.
