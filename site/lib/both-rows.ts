import {
  bestImageFields,
  companyFields,
  languageFields,
  ratingFields,
  releaseDateFields,
} from "../../packages/igdb-kit/src/game/index";
import type { IGDBClient } from "../../packages/igdb-kit/src/index";

/**
 * The rows of both-ways.ts, that scripts/both-ways.ts reads on IGDB. Their
 * games came out long ago: the date of one to come changes, and the page would
 * then say something false of it.
 */
export const asked = ({ games }: Pick<IGDBClient, "games">) => ({
  /** Its only date is a year. */
  dota: games.select("name", "first_release_date", ...releaseDateFields()).findByIdOrThrow(2283),
  /** Out on one console in six regions, not all on the same day. */
  nier: games.select("name", ...releaseDateFields()).findByIdOrThrow(11208),
  witcher3: games
    .select(
      "name",
      "cover.url",
      "cover.image_id",
      "franchise.name",
      "franchises.name",
      "websites.url",
      "websites.trusted",
      "age_ratings.organization",
      "age_ratings.rating_category",
      ...companyFields("name"),
      ...languageFields(),
    )
    .findByIdOrThrow(1942),
  /** Its first artwork is a sketch, and no logo: IGDB moves those out of `artworks`. */
  lastOfUs: games.select("name", ...bestImageFields()).findByIdOrThrow(1009),
  /** Rated 100 by one critic. */
  robotronX: games.select("name", ...ratingFields()).findByIdOrThrow(9186),
});
