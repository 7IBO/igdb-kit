// Field lists, offered on the link they read. A link through a table of its
// own (involved_companies, release_dates) means nothing by one field: six
// companies, and no word of who made the game. igdb-kit ships the lists of a
// game, with a function that reads each; the others are the docs' own.
import {
  ageRatingFields,
  alternativeNameFields,
  companyFields,
  externalIdFields,
  languageFields,
  multiplayerFields,
  releaseDateFields,
  videoLinkFields,
  websiteLinkFields,
} from "../../packages/igdb-kit/src/game/index.ts";

type FieldSet = {
  /** As igdb-kit writes it: companyFields(). None for a list of the docs. */
  call?: string;
  /** What it brings for each row of the link, in a few words. */
  gives: string;
  /** The function that reads it, and what comes out of it. */
  reader?: string;
  reads?: string;
  paths: readonly string[];
};

const own = (link: string, gives: string, ...fields: string[]): Record<string, FieldSet> => ({
  [link]: { gives, paths: fields.map((f) => `${link}.${f}`) },
});

const SETS: Record<string, Record<string, FieldSet>> = {
  games: {
    age_ratings: {
      call: "ageRatingFields()",
      gives: "the rating, its reasons, and the organization by id",
      reader: "ageRating()",
      reads: "picks the one of a country",
      paths: ageRatingFields(),
    },
    alternative_names: {
      call: "alternativeNameFields()",
      gives: "the name and its kind, as an acronym",
      reader: "alternativeTitles()",
      reads: "sorts them: acronym, regional title",
      paths: alternativeNameFields(),
    },
    external_games: {
      call: "externalIdFields()",
      gives: "the id and address on each store, the store by id",
      reader: "externalIds()",
      reads: "gives those of one store",
      paths: externalIdFields(),
    },
    involved_companies: {
      call: "companyFields()",
      gives: "the company and its role, as developer",
      reader: "companies()",
      reads: "sorts them by role",
      paths: companyFields(),
    },
    language_supports: {
      call: 'languageFields("name")',
      gives: "the language, and its use by id",
      reader: "languages()",
      reads: "says which have audio, subtitles, interface",
      paths: languageFields("name"),
    },
    multiplayer_modes: {
      call: "multiplayerFields()",
      gives: "modes and players, with the platform by id, and the game's platforms",
      reader: "multiplayer()",
      reads: "gives those of one platform",
      paths: multiplayerFields(),
    },
    release_dates: {
      call: "releaseDateFields()",
      gives: "the date, with platform, region and status by id",
      reader: "releaseDate()",
      reads: "picks the one of a region",
      paths: releaseDateFields(),
    },
    videos: {
      call: "videoLinkFields()",
      gives: "the name and the YouTube id",
      reader: "videoLinks()",
      reads: "gives the YouTube addresses",
      paths: videoLinkFields(),
    },
    websites: {
      call: "websiteLinkFields()",
      gives: "the address, and its kind by id",
      reader: "websiteLinks()",
      reads: "sorts them: official, social, wiki",
      paths: websiteLinkFields(),
    },
    ...own(
      "award_entries",
      "the award, its ceremony, and if it was won",
      "award_category.name",
      "award_category.award_ceremony.event.name",
      "winner",
    ),
    ...own("executables", "the file and its platform", "name", "platform.name"),
    ...own("game_localizations", "the title and its region", "name", "region.name"),
  },
  award_categories: own("award_entries", "the nominee, and if it won", "game.name", "winner"),
  collections: {
    ...own("as_child_relations", "the series it comes from, and how", "parent_collection.name", "type.name"),
    ...own(
      "as_parent_relations",
      "the series that comes from it, and how",
      "child_collection.name",
      "type.name",
    ),
  },
  companies: {
    ...own(
      "company_type_histories",
      "the type, and the parent company then",
      "company_type.name",
      "parent_company.name",
    ),
    ...own("websites", "the address and its kind", "url", "type.type"),
  },
  events: {
    ...own("event_networks", "the address and its network, as Twitch", "url", "network_type.name"),
    ...own("videos", "the name and the YouTube id", "name", "video_id"),
  },
  game_version_features: own(
    "values",
    "the edition, if it has the feature, and a note",
    "game.name",
    "included_feature",
    "note",
  ),
  network_types: own("event_networks", "the event and its address", "event.name", "url"),
  platform_versions: {
    ...own("companies", "the company and its role", "company.name", "developer", "manufacturer"),
    ...own("platform_version_release_dates", "the date and its region", "human", "release_region.region"),
  },
  platforms: own("websites", "the address and its kind", "url", "type.type"),
};

/**
 * The field list for a link of a table: involved_companies of games. Read
 * through other links ("developed."), its paths start with them, and
 * igdb-kit's function, which writes a game's own fields, no longer fits.
 */
export function setOf(endpoint: string, link: string, prefix = ""): FieldSet | undefined {
  const set = SETS[endpoint]?.[link];
  if (!set || !prefix) return set;
  return { gives: set.gives, paths: set.paths.map((p) => `${prefix}${p}`) };
}

/** igdb-kit's lists for a table, for the code that spells them by their call. */
export const setsOf = (endpoint: string) =>
  Object.values(SETS[endpoint] ?? {}).filter((s): s is FieldSet & { call: string } => Boolean(s.call));
