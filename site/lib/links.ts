// A linked field holds ids. What a person wants of it is nearly always the
// field that names its row: genres.name, cover.image_id, the company of an
// involved company. The menus offer that one first (settled on 23/12,
// Thibault can reopen it): picking "genres" gave [12, 31], and the way to
// the names was two levels down.
import type { FieldInfo } from "./query";

export type Schema = Record<string, FieldInfo[]>;

// The tables whose rows no `name` field names, or where another field is
// the one people read: a video's name is "Trailer".
const MAIN: Record<string, string> = {
  age_rating_categories: "rating",
  age_rating_content_descriptions: "description",
  age_rating_content_descriptions_v2: "description",
  age_ratings: "rating_category.rating",
  artworks: "image_id",
  award_category_icons: "image_id",
  award_category_type_icons: "image_id",
  award_ceremonies: "award_series.name",
  award_entries: "game.name",
  character_mug_shots: "image_id",
  collection_memberships: "collection.name",
  collection_relations: "child_collection.name",
  company_logos: "image_id",
  company_type_histories: "company_type.name",
  company_websites: "url",
  content_safety_rating_dimensions: "description",
  covers: "image_id",
  date_formats: "format",
  event_logos: "image_id",
  event_networks: "url",
  external_games: "uid",
  game_content_safety_ratings: "content_safety_rating.name",
  game_engine_logos: "image_id",
  game_release_formats: "format",
  game_statuses: "status",
  game_time_to_beats: "normally",
  game_types: "type",
  game_version_feature_values: "game_feature.title",
  game_version_features: "title",
  game_versions: "game.name",
  game_videos: "video_id",
  involved_companies: "company.name",
  language_supports: "language.name",
  logos: "image_id",
  multiplayer_modes: "*",
  platform_logos: "image_id",
  platform_version_companies: "company.name",
  platform_version_release_dates: "human",
  platform_websites: "url",
  popularity_primitives: "value",
  release_date_regions: "region",
  release_dates: "human",
  reports: "report_type.name",
  screenshots: "image_id",
  website_types: "type",
  websites: "url",
};

/** The path, from a row of this table, of the field people want of it first. */
export const mainField = (endpoint: string) => MAIN[endpoint] ?? "name";

/** The field a dotted path ends on: involved_companies.company from games is a link to companies. */
export function fieldAt(all: Schema, endpoint: string, path: string): FieldInfo | undefined {
  let ep: string | undefined = endpoint;
  let f: FieldInfo | undefined;
  for (const part of path.split(".")) {
    f = ep ? all[ep]?.find((x) => x.name === part) : undefined;
    if (!f) return undefined;
    ep = f.endpoint;
  }
  return f;
}

/** The tables a path of links goes through: "cover.image_type" from games is covers, then image_types. */
export function linksOf(all: Schema, endpoint: string, path: string) {
  const out: { prefix: string; endpoint: string }[] = [];
  let ep = endpoint;
  let prefix = "";
  for (const part of path.split(".").filter(Boolean)) {
    const f = all[ep]?.find((x) => x.name === part);
    if (!f?.endpoint) break;
    prefix += `${part}.`;
    ep = f.endpoint;
    out.push({ prefix, endpoint: ep });
  }
  return out;
}

/** What `x.*` holds: how many fields, and how many of them are still ids. */
export function starSize(all: Schema, endpoint: string) {
  const list = (all[endpoint] ?? []).filter((f) => !f.deprecated);
  return { fields: list.length, ids: list.filter((f) => f.endpoint).length };
}
