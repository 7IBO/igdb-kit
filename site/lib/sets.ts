// igdb-kit's own field lists, offered on the link they read. A link through
// a table of its own (involved_companies, release_dates) means nothing by
// one field: six companies, and no word of who made the game.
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

export type FieldSet = {
  /** As igdb-kit writes it: companyFields("name"). */
  call: string;
  /** What it brings, read after a dash of the menu or a verb. */
  gives: string;
  /** The function that reads it. */
  reader: string;
  paths: readonly string[];
};

const SETS: Record<string, Record<string, FieldSet>> = {
  games: {
    age_ratings: {
      call: "ageRatingFields()",
      gives: "each rating with its organization, PEGI or ESRB, and its reasons",
      reader: "ageRating()",
      paths: ageRatingFields(),
    },
    alternative_names: {
      call: "alternativeNameFields()",
      gives: "each name with what it is, as an acronym or a Japanese title",
      reader: "alternativeTitles()",
      paths: alternativeNameFields(),
    },
    external_games: {
      call: "externalIdFields()",
      gives: "each id with its service, as Steam or GOG",
      reader: "externalIds()",
      paths: externalIdFields(),
    },
    involved_companies: {
      call: 'companyFields("name")',
      gives: "each company with its role: developer, publisher, porting or supporting",
      reader: "companies()",
      paths: companyFields("name"),
    },
    language_supports: {
      call: "languageFields()",
      gives: "each language with its use: audio, subtitles or interface",
      reader: "languages()",
      paths: languageFields(),
    },
    multiplayer_modes: {
      call: "multiplayerFields()",
      gives: "each platform's modes and numbers of players",
      reader: "multiplayer()",
      paths: multiplayerFields(),
    },
    release_dates: {
      call: "releaseDateFields()",
      gives: "each date with its platform, region and status",
      reader: "releaseDate()",
      paths: releaseDateFields(),
    },
    videos: {
      call: "videoLinkFields()",
      gives: "each video with its name and its YouTube id",
      reader: "videoLinks()",
      paths: videoLinkFields(),
    },
    websites: {
      call: "websiteLinkFields()",
      gives: "each address with its kind, as official or Wikipedia",
      reader: "websiteLinks()",
      paths: websiteLinkFields(),
    },
  },
};

/** igdb-kit's field list for a link of a table: involved_companies of games. */
export const setOf = (endpoint: string, link: string): FieldSet | undefined => SETS[endpoint]?.[link];

/** Every list of a table, for the code that spells them. */
export const setsOf = (endpoint: string): FieldSet[] => Object.values(SETS[endpoint] ?? {});
