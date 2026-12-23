// What igdb-kit adds to one endpoint, beyond what IGDB's API answers: shown
// on its reference page, each line with the guide section that shows it.
import { guides } from "./guides";
import { IMAGES } from "./images";
import { rowsHref } from "./links";
import { fields } from "./schema";

/** `href` leads elsewhere than to a guide: to the query itself, ready to run. */
type Add = { code: string; text: string; guide: string; href?: string };

const G = {
  named: "queries#by-name",
  dates: "queries#dates",
  games: "queries#filters-made-for-games",
  search: "finding-games#a-search-box",
  store: "finding-games#ids-from-a-store",
  match: "finding-games#a-title-alone",
  family: "linked-data#dlcs-editions-and-series",
  byGames: "linked-data#rows-that-point-to-a-game",
  popular: "popularity",
  releases: "releases",
  display: "display",
  images: "display#images",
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
    { code: "mainGames()", text: "Full games in one filter: no DLC, mod or edition.", guide: G.games },
    {
      code: "igdb-kit/game",
      text: "Date, studios, stores and images to show.",
      guide: G.display,
    },
  ],
  search: [
    {
      code: "searchAll()",
      text: "Games, series and characters, ranked, no mods.",
      guide: G.search,
    },
    {
      code: "alternativeTitles",
      text: "Titles in other languages, each with its language.",
      guide: G.search,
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
      guide: "popularity#several-measures-at-once",
    },
    {
      code: "rankChanges()",
      text: "What climbed and what fell since a snapshot.",
      guide: "popularity#what-climbs-what-falls",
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
  artworks: [{ code: "bestImage()", text: "The game's hero image, else its cover.", guide: G.images }],
  logos: [{ code: "bestLogo()", text: "The logo for a dark or a light page.", guide: G.images }],
  game_localizations: [
    { code: "searchAll()", text: "Finds games by their localized titles.", guide: G.search },
    { code: "igdb-kit/i18n", text: "The title in the user's language.", guide: G.i18n },
  ],
  alternative_names: [{ code: "searchAll()", text: "Finds games by these names too.", guide: G.search }],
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

/**
 * What igdb-kit adds to an endpoint. What it adds to them all, first() or
 * iterate(), is told once in the guides: it stood on 45 pages (23/12).
 */
export const addsOf = (endpoint: string): Add[] => [...(BY[endpoint] ?? []), ...imageOf(endpoint)];

const RELATED = "linked-data#the-games-of-a-series-or-a-studio";
const EDITIONS = "linked-data#dlcs-editions-and-series";
const BY_GAME = "linked-data#rows-that-point-to-a-game";
const LINKS = "display#studios-and-stores";
const FROM_A_STORE = ["finding-games#ids-from-a-store", "playstation"];
const NAMES = ["languages#genres-themes-and-other-labels", "queries#by-name"];
/** The guides that start from one table, or the part of one that does. */
const GUIDES: Record<string, string[]> = {
  games: ["display", "finding-games", "queries"],
  search: ["finding-games"],
  alternative_names: ["finding-games#a-search-box", "languages#every-title-of-a-game"],
  external_games: FROM_A_STORE,
  external_game_sources: FROM_A_STORE,
  release_dates: ["releases"],
  release_date_regions: ["releases"],
  release_date_statuses: ["releases#window-and-statuses"],
  date_formats: ["releases#precision"],
  popularity_primitives: ["popularity"],
  popularity_types: ["popularity#which-measure"],
  covers: ["display#images"],
  artworks: ["display#images"],
  screenshots: ["display#images"],
  logos: ["display#images"],
  image_types: ["display#images"],
  websites: [LINKS],
  website_types: [LINKS],
  involved_companies: [LINKS, RELATED],
  companies: [RELATED],
  collections: [RELATED],
  collection_memberships: [RELATED],
  collection_relations: [RELATED],
  game_versions: [EDITIONS],
  game_types: [EDITIONS],
  game_time_to_beats: [BY_GAME],
  language_supports: ["languages"],
  languages: ["languages"],
  game_localizations: ["languages#every-title-of-a-game"],
  regions: ["languages#every-title-of-a-game"],
  genres: NAMES,
  themes: NAMES,
  platforms: ["queries#by-name"],
};

/** The address of a guide, or of a part of one: "display#images". */
export const guideHref = (at: string) => `/guides/${at}`;

export async function guidesFrom(endpoint: string) {
  const all = await guides();
  return (GUIDES[endpoint] ?? []).map((at) => {
    const guide = all.find((x) => x.slug === at.split("#")[0]);
    if (!guide) throw new Error(`/reference/${endpoint} names the guide ${at}, which does not exist`);
    return { href: guideHref(at), title: guide.title };
  });
}
