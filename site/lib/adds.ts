// What igdb-kit adds to one endpoint, beyond what IGDB's API answers: shown
// on its reference page, each line with the guide section that shows it.
// The lines come from the guides; a table not listed gets the common lines.
export type Add = { code: string; text: string; guide: string };

const G = {
  read: "queries#reading-results",
  named: "queries#relations-by-name",
  ids: "queries#reference-ids",
  dates: "queries#dates",
  games: "queries#named-filters-on-games",
  search: "finding-games#by-text-searchall",
  langs: "finding-games#titles-in-other-languages",
  store: "finding-games#by-store-id-findbyexternalids",
  match: "finding-games#by-title-gamesmatch",
  family: "linked-data#related-games-family-series-catalog",
  byGames: "linked-data#rows-that-point-to-games-findbygames-and-findby",
  popular: "popularity",
  releases: "releases",
  display: "display",
  images: "display#image-urls",
  i18n: "languages",
};

const BY: Record<string, Add[]> = {
  games: [
    {
      code: "searchAll()",
      text: "Search in every language, mods and editions left out, exact names first.",
      guide: G.search,
    },
    { code: "match()", text: "Find a game from a store title, with a score.", guide: G.match },
    {
      code: "findByExternalIds()",
      text: "A Steam, GOG or Xbox library to IGDB games, in one call.",
      guide: G.store,
    },
    {
      code: "family()",
      text: "Editions, DLCs, bundles and series of a game, in one multiquery.",
      guide: G.family,
    },
    { code: "popular()", text: "Games ranked by IGDB's popularity, read for you.", guide: G.popular },
    {
      code: "releases()",
      text: "A release calendar, with date precision and regions handled.",
      guide: G.releases,
    },
    { code: "mainGames()", text: "Full games only, as a catalog lists them, in one filter.", guide: G.games },
    {
      code: "igdb-kit/game",
      text: "Release date, studios, stores and images to show, with no request.",
      guide: G.display,
    },
  ],
  search: [
    {
      code: "searchAll()",
      text: "Games, characters, series, platforms and themes, ranked, mods left out.",
      guide: G.search,
    },
    {
      code: "alternativeTitles",
      text: "Also finds titles in other languages: 56 of 67 tested, against 26.",
      guide: G.langs,
    },
  ],
  external_games: [
    {
      code: "findByExternalIds()",
      text: "Store ids to games in a Map, unknown ids left out.",
      guide: G.store,
    },
  ],
  popularity_primitives: [
    { code: "popular()", text: "The games, ranked, instead of primitives to join.", guide: G.popular },
    {
      code: "weightedPopular()",
      text: "Several popularity types mixed with weights.",
      guide: "popularity#weightedpopular",
    },
    {
      code: "rankChanges()",
      text: "What climbed and what fell since a snapshot.",
      guide: "popularity#rankchanges",
    },
  ],
  release_dates: [
    {
      code: "releases()",
      text: "A calendar of games, precision, regions and statuses handled.",
      guide: G.releases,
    },
    {
      code: "releasedIn()",
      text: "Games out on a platform, in a region, in a window, as one filter.",
      guide: G.games,
    },
  ],
  companies: [
    {
      code: "catalog()",
      text: "A company's games with their roles, where a filter on its name can time out.",
      guide: G.family,
    },
    {
      code: "developedBy()",
      text: "Filter games by studio name; the id is looked up for you.",
      guide: G.games,
    },
  ],
  involved_companies: [
    { code: "catalog()", text: "A company's games with their roles, in one call.", guide: G.family },
    { code: "developedBy()", text: "Games by developer or publisher, by id or name.", guide: G.games },
  ],
  collections: [
    { code: "series()", text: "A series and its sub-series, in release order.", guide: G.family },
  ],
  platforms: [
    {
      code: 'named("PS5")',
      text: "Filter games by platform name or abbreviation; the id is looked up.",
      guide: G.named,
    },
  ],
  genres: [
    { code: 'named("RPG")', text: "Filter games by genre name, in 9 languages with labels.", guide: G.named },
  ],
  themes: [{ code: 'named("Horror")', text: "Filter games by theme name.", guide: G.named }],
  covers: [{ code: "imageUrl()", text: "The image URL at any size, with no request.", guide: G.images }],
  artworks: [
    { code: "imageUrl()", text: "The image URL at any size, and the game's hero image.", guide: G.images },
  ],
  screenshots: [{ code: "imageUrl()", text: "The image URL at any size, with no request.", guide: G.images }],
  game_localizations: [
    { code: "searchAll()", text: "Finds games by their localized titles.", guide: G.langs },
    { code: "igdb-kit/i18n", text: "The title and IGDB's labels in the user's language.", guide: G.i18n },
  ],
  alternative_names: [{ code: "searchAll()", text: "Finds games by these names too.", guide: G.langs }],
  game_time_to_beats: [
    { code: "findByGames()", text: "Times of many games in one call, a Map by game.", guide: G.byGames },
  ],
  websites: [
    {
      code: "igdb-kit/game",
      text: "Store and social links sorted and named, with no request.",
      guide: G.display,
    },
  ],
  age_ratings: [
    { code: "igdb-kit/game", text: "The rating of the user's country, with no request.", guide: G.display },
  ],
  language_supports: [
    {
      code: "supportsLanguage()",
      text: "Games with a French voice-over, or any language and kind, as one filter.",
      guide: G.games,
    },
  ],
  multiplayer_modes: [
    { code: "playableTogether()", text: "Games four can play on one Switch, as one filter.", guide: G.games },
  ],
};

const COMMON: Add[] = [
  { code: "first(), findById()", text: "One row or null, instead of a list of one.", guide: G.read },
  {
    code: "withCount()",
    text: "The rows and the total in one request, with where the page stands.",
    guide: G.read,
  },
  { code: "iterate()", text: "Every row, paged by id, stable at any depth.", guide: G.read },
];

/** What igdb-kit adds to an endpoint; `constant` names its generated ids. */
export function addsOf(endpoint: string, constant?: string): Add[] {
  const own = BY[endpoint] ?? [];
  const named = constant
    ? [{ code: `${constant}.…`, text: "Every row as a named id, so no number is hard-coded.", guide: G.ids }]
    : [];
  // A table with helpers of its own shows them; the common lines stay in the
  // comparison guide, linked under the list.
  return own.length || named.length ? [...own, ...named] : COMMON;
}
