// The fields of games by what they are for, in the Fields card and in the
// menus: alphabetical, the fourteen links from a game to other games were
// spread among fifty names.
export const gameGroups: [string, string[]][] = [
  ["Main", ["id", "name", "slug", "summary", "storyline", "url", "version_title"]],
  ["Release and status", ["first_release_date", "release_dates", "game_status", "game_type"]],
  [
    "Ratings",
    [
      "rating",
      "rating_count",
      "aggregated_rating",
      "aggregated_rating_count",
      "total_rating",
      "total_rating_count",
      "hypes",
    ],
  ],
  ["Images and videos", ["cover", "artworks", "screenshots", "videos"]],
  ["Platforms and companies", ["platforms", "involved_companies", "game_engines"]],
  ["Genres and themes", ["genres", "themes", "keywords", "game_modes", "player_perspectives", "tags"]],
  ["Series and franchises", ["franchises", "collections", "franchise"]],
  [
    "Related games",
    [
      "parent_game",
      "version_parent",
      "dlcs",
      "expansions",
      "standalone_expansions",
      "expanded_games",
      "bundles",
      "remakes",
      "remasters",
      "ports",
      "forks",
      "similar_games",
    ],
  ],
  [
    "Languages and regions",
    ["alternative_names", "game_localizations", "language_supports", "age_ratings", "multiplayer_modes"],
  ],
  [
    "Links and ids",
    ["websites", "external_games", "executables", "award_entries", "checksum", "created_at", "updated_at"],
  ],
];
