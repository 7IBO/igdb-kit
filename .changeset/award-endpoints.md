---
"igdb-kit": patch
---

Add IGDB's seven award endpoints (`award_entries`, `award_categories`, `award_category_types`, `award_ceremonies`, `award_series`, `award_category_icons`, `award_category_type_icons`), with `games.award_entries`, `events.award_ceremony` and the `AwardCategoryVotingTypeEnum` values of `voting_type`. `gameLink("award_entries")` is `"game"`, so `findByGames()` reads a game's nominations. Their descriptions come from IGDB's API docs, which list them since December 2026. docs/display.md shows how to select a game's awards.
