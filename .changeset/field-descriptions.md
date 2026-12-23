---
"igdb-kit": patch
---

The description of 44 fields says what the field holds, where IGDB's own line was about another field or misled: `url` is the page on igdb.com, or the address of the image at 90 px wide on an image, `games.franchises` includes the main franchise, `games.age_ratings` has one rating per board, `companies.country` is an ISO 3166-1 number. The ten fields IGDB never fills say so, with the one to read instead where there is one: `date` for `release_dates.d`. In the editor, in `igdb-kit/schema` and in the MCP server.
