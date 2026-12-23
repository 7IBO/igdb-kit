import docsFields from "../../packages/igdb-kit/codegen/docs-fields.json";
import { endpoints } from "../../packages/igdb-kit/src/generated/schema.ts";
import { endpointNames, endpointSchema } from "../../packages/igdb-kit/src/schema/index.ts";
import { KIT_FILTERS } from "./query";
import side from "./side.json";

export type Field = {
  name: string;
  type: string;
  array: boolean;
  endpoint?: string;
  description: string;
  deprecated: boolean;
  /** A link to a large table with names (franchises, companies): igdb-kit's named() looks them up. */
  named?: boolean;
};

import pkg from "../../packages/igdb-kit/package.json";
// The version shown is the package's own, read at build.
export const KIT = { name: "igdb-kit", version: pkg.version };

const titles = new Map((docsFields as { name: string; path: string }[]).map((e) => [e.path, e.name]));

export const allEndpoints = [...endpointNames] as string[];

/** The page title: the endpoint's own name, readable ("release_dates" is "Release dates"). */
export function title(endpoint: string) {
  return endpoint.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

/** IGDB's name for one row ("Release Date"), as its docs write it. */
export function rowName(endpoint: string) {
  return titles.get(endpoint) ?? title(endpoint);
}

// The large tables a person names rather than numbers. Others with a name
// (alternative names, videos, websites) are read through their game.
const NAMED_TABLES = new Set(["games", "franchises", "collections", "keywords", "game_engines", "companies"]);

const read = new Map<string, Field[]>();
export function fields(endpoint: string): Field[] {
  const known = read.get(endpoint);
  if (known) return known;
  const list = endpointSchema(endpoint as never).fields.map((f) => ({
    name: f.name,
    type: f.type,
    array: Boolean(f.array),
    endpoint: f.endpoint,
    description: f.description ?? "",
    deprecated: Boolean(f.deprecated),
    ...(f.endpoint && NAMED_TABLES.has(f.endpoint) ? { named: true } : {}),
  }));
  read.set(endpoint, list);
  return list;
}

/** The field a condition names, through links too, or one of igdb-kit's own filters. */
export function fieldOf(endpoint: string, path: string): Field | undefined {
  const own = KIT_FILTERS[endpoint]?.find((f) => f.name === path);
  if (own) return own;
  let ep: string | undefined = endpoint;
  let f: Field | undefined;
  for (const part of path.split(".")) {
    f = ep && allEndpoints.includes(ep) ? fields(ep).find((x) => x.name === part) : undefined;
    if (!f) return undefined;
    ep = f.endpoint;
  }
  return f;
}

/** Whether IGDB searches this table by words (search()). */
export const searchable = (endpoint: string) =>
  Boolean((endpoints as Record<string, { searchable: boolean }>)[endpoint]?.searchable);

export const mostUsed = [
  "games",
  "search",
  "platforms",
  "companies",
  "release_dates",
  "covers",
  "genres",
  "popularity_primitives",
];

export const sideGroups = (side as unknown as { groups: [string, string[]][] }).groups.map(
  ([label, list]) => ({
    label,
    endpoints: list.filter((e) => allEndpoints.includes(e)),
  }),
);

// Endpoints the sidebar groups miss still get a page and a place.
const grouped = new Set([...mostUsed, ...sideGroups.flatMap((g) => g.endpoints)]);
const rest = allEndpoints.filter((e) => !grouped.has(e));
if (rest.length) sideGroups.push({ label: "Other", endpoints: rest });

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
  ["Series and franchises", ["franchise", "franchises", "collections"]],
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

export function groupsOf(endpoint: string, list: Field[]) {
  if (endpoint !== "games") return [{ label: "All fields", fields: list }];
  const byName = new Map(list.map((f) => [f.name, f]));
  const used = new Set<string>();
  const groups = gameGroups.map(([label, names]) => ({
    label,
    fields: names.flatMap((n) => {
      const f = byName.get(n);
      if (!f) return [];
      used.add(n);
      return [f];
    }),
  }));
  const left = list.filter((f) => !used.has(f.name));
  if (left.length) groups.push({ label: "Other", fields: left });
  return groups;
}

export function relations(endpoint: string) {
  const own = fields(endpoint).filter((f) => f.endpoint);
  const byTarget = new Map<string, string[]>();
  for (const f of own) byTarget.set(f.endpoint!, [...(byTarget.get(f.endpoint!) ?? []), f.name]);
  const renamed = [...byTarget]
    .filter(([t, names]) => !(names.length === 1 && names[0] === t))
    .sort(([a], [b]) => (a === endpoint ? -1 : b === endpoint ? 1 : a.localeCompare(b)));
  const same = [...byTarget]
    .filter(([t, names]) => names.length === 1 && names[0] === t)
    .map(([t]) => t)
    .sort();
  const from: string[] = [];
  for (const other of allEndpoints) {
    if (other === endpoint) continue;
    for (const f of fields(other)) if (f.endpoint === endpoint) from.push(`${other}.${f.name}`);
  }
  return { renamed, same, from };
}

export const leads: Record<string, string> = {
  games: "Video games, with their releases, ratings, images and links to every other table.",
  platforms: "Consoles, computers and other devices games run on.",
  companies: "Developers and publishers, with their logos and the games they made.",
  search: "One search across games, characters, collections, companies, platforms and themes.",
  covers: "The cover art of each game, by image id.",
  release_dates: "One row per game, platform and region release.",
  genres: "The genres a game belongs to.",
  popularity_primitives: "Popularity measures per game, refreshed by IGDB every day.",
};
