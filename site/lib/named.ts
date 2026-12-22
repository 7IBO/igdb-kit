// Tables whose rows a query may name instead of giving their ids, as
// igdb-kit's named() does: their names are short and unique.
export const NAMED = new Set([
  "platforms",
  "genres",
  "themes",
  "game_modes",
  "player_perspectives",
  "platform_families",
  "languages",
  "regions",
  "game_release_formats",
]);
