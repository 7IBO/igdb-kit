import docsFields from "../../packages/igdb-kit/codegen/docs-fields.json";
import neverFilled from "../../packages/igdb-kit/codegen/never-filled.json";
import { endpoints, removedFields } from "../../packages/igdb-kit/src/generated/schema.ts";
import { endpointNames, endpointSchema } from "../../packages/igdb-kit/src/schema/index.ts";
import fill from "../data/fill.json";
import { ADVICE } from "./advice";
import { gameGroups } from "./groups";
import type { Pointing } from "./links";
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
  /** How many of the table's rows IGDB fills it on, of how many (data/fill.json). */
  filled?: [number, number];
  /** On no row at all: IGDB lists it and never fills it. */
  empty?: boolean;
  /** A list: how many rows it holds on the rows people try, usually, at most and on average. */
  lists?: [usual: number, most: number, mean: number];
  /** What it weighs in a row, in bytes, on average. */
  bytes?: number;
  /** What IGDB's docs leave out, and the field to take instead when there is a better one. */
  advice?: string;
  use?: string;
};

import pkg from "../../packages/igdb-kit/package.json";
// The version shown is the package's own, read at build.
export const KIT = { name: "igdb-kit", version: pkg.version };

const titles = new Map((docsFields as { name: string; path: string }[]).map((e) => [e.path, e.name]));

export const allEndpoints = [...endpointNames] as string[];

/** The fields IGDB gave another name, or dropped: the table, the name it had, the one it has. */
export const replaced = allEndpoints.flatMap((e) =>
  Object.entries(removedFields[endpointSchema(e as never).entity] ?? {}).map(
    ([old, now]) => [e, old, now] as const,
  ),
);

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
export const NAMED_TABLES = new Set([
  "games",
  "franchises",
  "collections",
  "keywords",
  "game_engines",
  "companies",
]);

const tables = fill.tables as unknown as Record<
  string,
  {
    rows: number;
    filled: Record<string, number>;
    lists: Record<string, [number, number, number]>;
    bytes: Record<string, number>;
  }
>;
/** The rows of each reference table by how many recent games use them: the PlayStation 5 before Linux. */
export const USED = fill.used as unknown as Record<string, number[]>;
/** The day the rows were counted. */
export const COUNTED = fill.measured;
/** A field IGDB lists and never fills, with the one that holds the same. Another table's is said, not offered. */
const emptyField = (instead: string | null) => ({
  empty: true,
  advice: `IGDB never fills it${instead ? `: ${instead} holds the same` : ""}.`,
  use: instead?.includes(".") ? undefined : (instead ?? undefined),
});
const read = new Map<string, Field[]>();
export function fields(endpoint: string): Field[] {
  const known = read.get(endpoint);
  if (known) return known;
  const t = tables[endpoint];
  const never = (neverFilled as unknown as Record<string, Record<string, string | null>>)[endpoint] ?? {};
  const all = endpointSchema(endpoint as never).fields.map((f) => ({
    name: f.name,
    type: f.type,
    array: Boolean(f.array),
    endpoint: f.endpoint,
    description: f.description ?? "",
    deprecated: Boolean(f.deprecated),
    ...(f.endpoint && NAMED_TABLES.has(f.endpoint) ? { named: true } : {}),
    ...(t && t.filled[f.name] !== undefined
      ? { filled: [t.filled[f.name], t.rows] as [number, number] }
      : {}),
    ...(t?.lists[f.name] ? { lists: t.lists[f.name] } : {}),
    ...(t?.bytes[f.name] ? { bytes: t.bytes[f.name] } : {}),
    ...(ADVICE[`${endpoint}.${f.name}`]
      ? { advice: ADVICE[`${endpoint}.${f.name}`].say, use: ADVICE[`${endpoint}.${f.name}`].use }
      : {}),
    ...(f.name in never ? emptyField(never[f.name] ?? null) : {}),
  }));
  // A field with a better one comes after it, wherever fields are listed.
  const list = all.filter((f) => !f.use);
  for (const f of all.filter((x) => x.use)) list.splice(list.findIndex((x) => x.name === f.use) + 1, 0, f);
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
  const from: Pointing[] = [];
  for (const other of allEndpoints) {
    if (other === endpoint) continue;
    for (const f of fields(other))
      if (f.endpoint === endpoint) from.push({ table: other, field: f.name, list: f.array });
  }
  // Search answers rows of every table, by words: nothing is looked up there by id.
  const oneWay = from.filter((p) => !byTarget.has(p.table) && p.table !== "search");
  return { renamed, same, from, oneWay };
}

/** What a table holds, where its name does not say it: over its page, in the list and in search results. */
export const leads: Record<string, string> = {
  games: "Video games, with their releases, ratings, images and links to every other table.",
  platforms: "Consoles, computers and other devices games run on.",
  companies: "Developers and publishers, with their logos and the games they made.",
  search: "One search across games, characters, collections, companies, platforms and themes.",
  covers: "The cover art of each game, by image id.",
  release_dates: "One row per game, platform and region release.",
  genres: "The genres a game belongs to.",
  popularity_primitives: "Popularity measures per game, refreshed by IGDB every day.",
  age_rating_categories: "Every rating a board can give: E and M from ESRB, 7 and 18 from PEGI.",
  age_rating_content_description_types:
    "The two kinds of age rating reasons: content and interactive elements.",
  age_rating_content_descriptions: "The older reasons behind an age rating. New ones are in the v2 table.",
  age_rating_content_descriptions_v2:
    "The reasons behind an age rating, such as blood, in each board's words.",
  age_rating_organizations: "The boards that rate games: ESRB, PEGI, CERO, USK and others.",
  age_ratings: "The PEGI, ESRB or CERO rating of a game, with its reasons.",
  alternative_names: "Other names of a game: acronyms, working titles, Japanese titles.",
  artwork_types: "The kinds of artwork: key art, concept art, infographic and others.",
  artworks: "Official art of games, by image id.",
  award_categories: "The awards of one ceremony, such as Best Narrative, with their nominees.",
  award_category_icons: "The icon of an award at one ceremony, by image id.",
  award_category_type_icons: "The default icon of each kind of award, by image id.",
  award_category_types: "Kinds of awards that come back each year, such as Game of the Year.",
  award_ceremonies: "Each edition of a ceremony, such as The Game Awards 2026, with its awards.",
  award_entries: "Each nominee of an award, and which one won.",
  award_series: "Ceremonies that come back each year, such as The Game Awards.",
  character_genders: "The genders IGDB gives to characters.",
  character_mug_shots: "The portraits of characters, by image id.",
  character_species: "The species IGDB gives to characters: human, alien, animal, android.",
  characters: "Characters of games, with their gender, species and portrait.",
  collection_membership_types: "How a game belongs to a series: as a member or a spin-off.",
  collection_memberships: "Which game is in which series, and as what.",
  collection_relation_types: "How two series are linked: subseries, spin-off series, story arc.",
  collection_relations: "Which series comes from which, and how: Mega Man X from Mega Man.",
  collection_types: "The kinds of collections. IGDB has one, Series.",
  collections: "Series of games, such as Mario Kart.",
  company_logos: "The logo of each company, by image id.",
  company_sizes: "Company sizes by number of employees, from 0-1 to 5000+.",
  company_statuses: "Whether a company is active, defunct, merged or renamed.",
  company_type_histories: "What a company was over time: main company, division, subsidiary, and of whom.",
  company_types: "The kinds of companies: main company, division, subsidiary, holding, solo dev.",
  company_websites: "The sites of companies, each with its kind.",
  content_safety_rating_dimensions: "The subjects a content safety rating covers, one by one.",
  content_safety_ratings: "The levels a game's content safety is rated on.",
  date_formats: "How precise a date is: day, month, quarter, year or to be decided.",
  entity_types: "The kinds of rows a report can be about.",
  event_logos: "The logos of events, by image id.",
  event_networks: "Where an event is shown or announced: Twitch, YouTube, its site.",
  events: "Shows and conferences, with their dates, games and videos.",
  executables: "The .exe files of games, to recognize one that runs on a computer.",
  external_game_sources: "The stores and services external ids come from, such as Steam or GOG.",
  external_games: "The ids of a game on Steam, GOG, Epic, Xbox and other services.",
  franchises: "Franchises such as Mario or Zelda, with their games.",
  game_content_safety_ratings: "The content safety rating of each game, by subject.",
  game_engine_logos: "The logos of game engines, by image id.",
  game_engines: "Engines such as Unity and Unreal, with their companies and platforms.",
  game_localizations: "The title and cover of a game in another region.",
  game_modes: "How a game is played, alone or with others.",
  game_release_formats: "Whether a store sells a game as digital or physical.",
  game_statuses: "Where a game stands: released, alpha, beta, early access, offline, cancelled.",
  game_time_to_beats: "How long a game takes: hastily, normally and completely.",
  game_types: "What a game is: main game, DLC, expansion, bundle, remake, port, mod.",
  game_version_feature_values: "What each edition of a game has or lacks, feature by feature.",
  game_version_features: "The features that set the editions of a game apart, such as a bonus mission.",
  game_versions: "The editions of a game side by side: Standard, Gold, Collector's.",
  game_videos: "Trailers and other videos of a game, by YouTube id.",
  image_types: "What an image shows: cover, logo, key art, concept art.",
  involved_companies: "Who developed, published or ported each game.",
  keywords: "Free tags of games, such as steampunk.",
  language_support_types: "How a language is supported: audio, subtitles or interface.",
  language_supports: "The languages of a game: audio, subtitles and interface.",
  languages: "The languages games are translated to, with their native name and locale.",
  logos: "The logos of games, by image id.",
  multiplayer_modes: "Co-op, split screen and numbers of players, by platform.",
  network_types: "The networks of an event: Twitch, YouTube, Twitter, official website.",
  platform_families: "Families of consoles, such as PlayStation or Xbox.",
  platform_logos: "The logos of platforms, by image id.",
  platform_types: "What a platform is: console, portable, computer, arcade, operating system.",
  platform_version_companies: "Who developed or made each model of a console.",
  platform_version_release_dates: "When each model of a console came out, by region.",
  platform_versions: "The models of a console, such as Slim, Pro or OLED.",
  platform_websites: "The official sites of platforms.",
  player_perspectives: "How a game is seen: first person, side view and others.",
  popularity_types: "The popularity measures IGDB keeps: visits, want to play, playing, Steam peak players.",
  regions: "The regions a title or cover is localized for: Europe, Japan, Korea.",
  release_date_regions: "Where a release date holds: Europe, North America, Japan, worldwide.",
  release_date_statuses: "What a release date is for: full release, early access, alpha, beta.",
  report_types: "Why a row is reported, such as a duplicate.",
  reports: "Rows reported to IGDB, such as two games that are one.",
  screenshots: "Screenshots of games, by image id.",
  themes: "The themes of a game, such as horror or survival.",
  website_types: "The kinds of websites: official, wiki, store, social network.",
  websites: "The official site, stores and social pages of a game.",
};
