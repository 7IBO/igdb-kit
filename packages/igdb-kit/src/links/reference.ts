import { DAY_MS } from "../core/util";
import type { EndpointName } from "../generated/schema";

/**
 * The endpoints whose rows rarely change, each small enough for one request (measured October 2026: 220
 * platforms, 28 languages, 23 genres, 3 regions…). `expand()` reads them whole once and keeps
 * them in the client's cache, so expanding their ids usually costs no request.
 */
export const REFERENCE_ENDPOINTS: ReadonlySet<EndpointName> = new Set<EndpointName>([
  "age_rating_categories",
  "age_rating_content_description_types",
  "age_rating_content_descriptions_v2",
  "age_rating_organizations",
  "artwork_types",
  "character_genders",
  "character_species",
  "collection_membership_types",
  "collection_relation_types",
  "collection_types",
  "company_sizes",
  "company_statuses",
  "company_types",
  "date_formats",
  "external_game_sources",
  "game_modes",
  "game_release_formats",
  "game_statuses",
  "game_types",
  "genres",
  "image_types",
  "language_support_types",
  "languages",
  "network_types",
  "platform_families",
  "platform_types",
  "platforms",
  "player_perspectives",
  "popularity_types",
  "regions",
  "release_date_regions",
  "release_date_statuses",
  "themes",
  "website_types",
]);

/** How long `expand()` keeps a reference endpoint when its query sets no `cache()`: a day. */
export const REFERENCE_TTL_MS: number = DAY_MS;
