// The fields each reference page opens on: a few of the table's own, that
// say what one of its rows is. An empty column in a first answer reads like
// a mistake, so the rule leaves out what IGDB fills on few rows (fill.json).
import { mainField } from "./links";
import type { QueryState } from "./query";
import { type Field, fieldOf, fields } from "./schema";

/** Tables whose rows the rule below shows badly, in the order they read. */
export const BY_HAND: Record<string, string[]> = {
  games: ["name", "first_release_date", "rating"],
  search: ["name", "alternative_name", "game", "published_at"],
  companies: ["name", "country", "logo", "status"],
  involved_companies: ["game", "company", "developer", "publisher"],
  platforms: ["name", "abbreviation", "generation", "platform_type"],
  platform_versions: ["name", "summary", "platform_logo"],
  platform_version_companies: ["company", "developer", "manufacturer"],
  platform_version_release_dates: ["date", "human", "release_region"],
  release_dates: ["game", "platform", "date", "human", "release_region"],
  events: ["name", "start_time", "live_stream_url", "event_logo"],
  external_games: ["name", "game", "external_game_source", "uid"],
  age_ratings: ["organization", "rating_category", "rating_content_descriptions"],
  multiplayer_modes: ["game", "platform", "onlinecoop", "offlinecoop"],
  popularity_primitives: ["game_id", "popularity_type", "value", "calculated_at"],
  collections: ["name", "slug", "type", "games"],
  game_versions: ["game", "url"],
  game_version_features: ["title", "position", "values"],
  network_types: ["name"],
};

const FIRST = [
  "name",
  "title",
  "slug",
  "game",
  "image_id",
  "width",
  "height",
  "url",
  "category",
  "type",
  "date",
  "human",
  "platform",
  "region",
  "value",
  "description",
];
const NEVER = ["id", "checksum", "created_at", "updated_at", "alpha_channel", "animated"];
const RARE = 0.2;

export const filledOn = (f: Field) => (f.filled ? f.filled[0] / f.filled[1] : 1);

export function opensOn(endpoint: string): string[] {
  const all = fields(endpoint).filter((f) => !f.deprecated);
  const names = all.filter((f) => filledOn(f) >= RARE && !NEVER.includes(f.name)).map((f) => f.name);
  // An image's url is its small thumbnail: image_id already says which one.
  const own = names.includes("image_id") ? names.filter((n) => n !== "url") : names;
  const picked =
    BY_HAND[endpoint] ??
    [...FIRST.filter((n) => own.includes(n)), ...own.filter((n) => !FIRST.includes(n))].slice(0, 4);
  // A linked field shows what it points to, not its number (lib/links).
  return picked.map((n) => {
    const link = all.find((f) => f.name === n)?.endpoint;
    return link ? `${n}.${mainField(link, `${endpoint}.${n}`)}` : n;
  });
}

/**
 * The query each reference page opens on, the plainest one: a few of the
 * endpoint's own fields, no filter, in id order. Filters and options are one
 * click away, never in the way of reading the data. Search alone opens with
 * its words: without them IGDB answers with rows of any kind, people first.
 */
export const opening = (endpoint: string): QueryState => ({
  endpoint,
  ...(endpoint === "search" ? { search: "zelda" } : {}),
  select: opensOn(endpoint),
  where: [],
  sort: { field: "id", dir: "asc" },
  limit: 10,
  offset: 0,
  returns: "list",
});

/**
 * The fields a query reaches through a link, by path, with the id IGDB sends
 * of each linked row: "game.name" and "game.id".
 */
export function reached({ endpoint, select, where }: QueryState): Record<string, Field> {
  const out: Record<string, Field> = {};
  for (const path of [...select, ...where.map((c) => c.field)]) {
    const parts = path.split(".");
    for (const [i, name] of parts.slice(1).entries()) {
      const link = parts.slice(0, i + 1).join(".");
      for (const p of [`${link}.id`, `${link}.${name}`]) {
        const f = fieldOf(endpoint, p);
        if (f) out[p] = f;
      }
    }
  }
  return out;
}
