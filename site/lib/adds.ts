// What igdb-kit adds to one endpoint, beyond what IGDB's API answers: shown
// on its reference page, each line with the guide section that shows it.
// The lines come from the guides; a table not listed gets the common lines.
import { IMAGES } from "./images";
import { rowsHref } from "./links";
import { fields } from "./schema";

/** `href` leads elsewhere than to a guide: to the query itself, ready to run. */
export type Add = { code: string; text: string; guide: string; href?: string };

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
  pictures: "display#pictures-and-platform-versions",
  i18n: "languages",
};

const BY: Record<string, Add[]> = {
  games: [
    {
      code: "searchAll()",
      text: "Search in every language, exact names first, no mods.",
      guide: G.search,
    },
    { code: "match()", text: "A game from a store title, with a score.", guide: G.match },
    {
      code: "findByExternalIds()",
      text: "A Steam, GOG or Xbox library, in one call.",
      guide: G.store,
    },
    {
      code: "family()",
      text: "Editions, DLCs, bundles and series, in one request.",
      guide: G.family,
    },
    { code: "popular()", text: "Games ranked by IGDB's popularity.", guide: G.popular },
    {
      code: "releases()",
      text: "A release calendar, by region and platform.",
      guide: G.releases,
    },
    { code: "mainGames()", text: "Full games only, in one filter.", guide: G.games },
    {
      code: "igdb-kit/game",
      text: "Date, studios, stores and images to show.",
      guide: G.display,
    },
  ],
  search: [
    {
      code: "searchAll()",
      text: "All tables, ranked, no mods.",
      guide: G.search,
    },
    {
      code: "alternativeTitles",
      text: "Titles in other languages: 56 of 67 found, against 26.",
      guide: G.langs,
    },
  ],
  external_games: [
    {
      code: "findByExternalIds()",
      text: "Store ids to games, in one call.",
      guide: G.store,
    },
  ],
  popularity_primitives: [
    { code: "popular()", text: "The games themselves, ranked.", guide: G.popular },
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
      text: "A calendar of games, by region and platform.",
      guide: G.releases,
    },
    {
      code: "releasedIn()",
      text: "Games by platform, region and dates, in one filter.",
      guide: G.games,
    },
  ],
  companies: [
    {
      code: "catalog()",
      text: "Its games, with its role in each.",
      guide: G.family,
    },
    {
      code: "developedBy()",
      text: "Games by studio, by name or id.",
      guide: G.games,
    },
  ],
  involved_companies: [
    { code: "catalog()", text: "A company's games, with its role in each.", guide: G.family },
    { code: "developedBy()", text: "Games by studio, by name or id.", guide: G.games },
  ],
  collections: [
    { code: "series()", text: "A series and its sub-series, in release order.", guide: G.family },
  ],
  platforms: [
    {
      code: 'named("PS5")',
      text: "Games by platform, by its name.",
      guide: G.named,
    },
  ],
  platform_families: [
    {
      code: "findBy()",
      text: "The platforms of every family, in one request.",
      guide: G.byGames,
    },
    {
      code: "g.platforms.platform_family",
      text: "Games on any PlayStation, in one condition.",
      guide: G.games,
      href: rowsHref({ table: "games", field: "platforms.platform_family", list: false }, 1),
    },
  ],
  genres: [{ code: 'named("RPG")', text: "Games by genre, by its name.", guide: G.named }],
  themes: [{ code: 'named("Horror")', text: "Games by theme, by its name.", guide: G.named }],
  artworks: [{ code: "bestImage()", text: "The game's hero image, else its cover.", guide: G.pictures }],
  logos: [{ code: "bestLogo()", text: "The logo for a dark or a light page.", guide: G.pictures }],
  game_localizations: [
    { code: "searchAll()", text: "Finds games by their localized titles.", guide: G.langs },
    { code: "igdb-kit/i18n", text: "The title in the user's language.", guide: G.i18n },
  ],
  alternative_names: [{ code: "searchAll()", text: "Finds games by these names too.", guide: G.langs }],
  game_time_to_beats: [
    { code: "findByGames()", text: "Times of many games, in one call.", guide: G.byGames },
  ],
  websites: [
    {
      code: "igdb-kit/game",
      text: "Store and social links, sorted and named.",
      guide: G.display,
    },
  ],
  age_ratings: [{ code: "igdb-kit/game", text: "The rating of the user's country.", guide: G.display }],
  language_supports: [
    {
      code: "supportsLanguage()",
      text: "Games with a French voice-over, in one filter.",
      guide: G.games,
    },
  ],
  multiplayer_modes: [
    { code: "playableTogether()", text: "Games four can play on one Switch, in one filter.", guide: G.games },
  ],
};

const COMMON: Add[] = [
  { code: "first(), findById()", text: "One row or null, not a list of one.", guide: G.read },
  {
    code: "withCount()",
    text: "The rows and the total, in one request.",
    guide: G.read,
  },
  { code: "iterate()", text: "Every row, page after page.", guide: G.read },
];

/**
 * imageUrl() on a table of images and on every table that links to one: for a
 * company, the logo is what it is first asked for, and nothing said how (23/12).
 */
function imageOf(endpoint: string): Add[] {
  const link = fields(endpoint).find((f) => f.endpoint && IMAGES[f.endpoint] && !f.deprecated && !f.array);
  const from = IMAGES[endpoint] ? "image_id" : link && `${link.name}.image_id`;
  if (!from) return [];
  const what = (IMAGES[endpoint]?.as ?? link?.name ?? "image").replace(/_/g, " ");
  return [
    {
      code: "imageUrl()",
      text: `The ${what} at any size, from ${from}: IGDB's own url is 90 px wide.`,
      guide: G.images,
    },
  ];
}

/** What igdb-kit adds to an endpoint; `constant` names its generated ids. */
export function addsOf(endpoint: string, constant?: string): Add[] {
  const named = constant
    ? [{ code: `${constant}.…`, text: "Every row as a typed name, in place of its id.", guide: G.ids }]
    : [];
  const own = [...(BY[endpoint] ?? []), ...named];
  // A table with helpers of its own shows them; the common lines stay in the
  // comparison guide, linked under the list.
  return [...own, ...imageOf(endpoint), ...(own.length ? [] : COMMON)];
}
