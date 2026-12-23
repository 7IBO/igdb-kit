import * as generated from "../../packages/igdb-kit/src/generated/schema.ts";
import { en } from "../../packages/igdb-kit/src/i18n/en.ts";
import { endpointSchema } from "../../packages/igdb-kit/src/schema/index.ts";
import type { Use, Value } from "./address";
import { opening } from "./opens";
import { ordered } from "./order";
import type { QueryState } from "./query";
import { allEndpoints, fieldOf, fields, leads } from "./schema";
import { az, type RefRow, rowLabel } from "./tables";
import { constants, refRows } from "./written";

export type By = "key" | "id";
export type Enum = {
  /** As igdb-kit exports it: Platform. */
  name: string;
  /** The table it is made from: platforms. */
  table: string;
  about: string;
  /** The fields that hold its values: games.platforms, the ones on games first. */
  used: string[];
  values: Value[];
  /** The column its values come sorted by. */
  by: By;
  /** The ids a long one shows before the others: its most used values. */
  first: number[];
  /** The value its page opens on, and its examples name. */
  picked: Value;
  /** Whether igdb-kit names its values in several languages. */
  translated: boolean;
  /** The rows that hold a value, and a query for them. The first is the one its page opens on. */
  uses: (Use & { query: QueryState })[];
};

/** Past this many values, a reader looks for a name, and a list no longer shows whole. */
export const LONG = 40;

/**
 * Where a reader means other rows than the first field that holds the enum:
 * the games rated 18 rather than the ratings, the releases of a region
 * rather than those of a console's model. With the order that makes sense of
 * them, where it is not their id.
 */
export const MEANT: Record<string, { path: string; only?: string[]; sort?: QueryState["sort"] }[]> = {
  age_rating_categories: [{ path: "games.age_ratings.rating_category" }],
  age_rating_content_descriptions_v2: [{ path: "games.age_ratings.rating_content_descriptions" }],
  age_rating_organizations: [{ path: "games.age_ratings.organization" }],
  collection_types: [{ path: "collections.type" }],
  date_formats: [{ path: "release_dates.date_format" }],
  // The cover of a game is in covers, its other images are artworks.
  image_types: [{ path: "artworks.image_type" }, { path: "covers.image_type", only: ["MainCover"] }],
  languages: [{ path: "games.language_supports.language" }],
  popularity_types: [
    { path: "popularity_primitives.popularity_type", sort: { field: "value", dir: "desc" } },
  ],
  release_date_regions: [{ path: "release_dates.release_region" }],
  website_types: [{ path: "websites.type" }],
};
/** The value a page opens on, where the first of its list says little or is on few rows (counted on 23/12). */
export const PICKED: Record<string, string> = {
  age_rating_categories: "PEGI_18",
  company_sizes: "Employees5000Plus",
  game_statuses: "EarlyAccess",
  genres: "Shooter",
  languages: "French",
  platforms: "PlayStation5",
  popularity_types: "Steam24hrPeakPlayers",
  regions: "Japan",
  release_date_statuses: "FullRelease",
};

/** The rows of a reference table that igdb-kit names. */
function valuesOf(rows: RefRow[], keys: Record<string, string>): Value[] {
  return rows.flatMap((row) => {
    const key = keys[row.id];
    if (!key) return [];
    const also = [row.abbreviation, row.by].filter((t) => typeof t === "string" && t !== key).join(" ");
    return [{ key, id: row.id, label: rowLabel(row), ...(also ? { also } : {}) }];
  });
}

/** The fields that hold each enum, the ones on games first. */
async function users() {
  const consts = await constants();
  const used = new Map<string, string[]>();
  for (const endpoint of allEndpoints.toSorted((a, b) => Number(b === "games") - Number(a === "games")))
    for (const field of fields(endpoint))
      if (field.endpoint && consts[field.endpoint])
        used.set(field.endpoint, [...(used.get(field.endpoint) ?? []), `${endpoint}.${field.name}`]);
  return used;
}

/** Whether label() has names for a table: a platform has the same one everywhere. */
const translated = (table: string) => table in en.labels;

async function read(): Promise<Enum[]> {
  const consts = await constants();
  const rows = await refRows();
  const used = await users();
  return Object.entries(consts)
    .map(([table, { name, keys }]) => {
      const all = valuesOf(rows[table] ?? [], keys);
      const long = all.length > LONG;
      // IGDB's own order goes from Released to Cancelled, or from the exact
      // day to the year; a long list is looked up by name.
      const values = all.toSorted(long ? (a, b) => az.compare(a.key, b.key) : (a, b) => a.id - b.id);
      const top = (rows[table] ?? []).filter((r) => r.top).toSorted((a, b) => (a.top ?? 0) - (b.top ?? 0));
      const named = (key: string | undefined) => values.find((v) => v.key === key);
      // The most used of a long list, the first of a short one.
      const picked =
        named(PICKED[table]) ??
        values.find((v) => v.id === (long ? top[0]?.id : v.id)) ??
        (values[0] as Value);
      const own = used.get(table) ?? [];
      const uses = (MEANT[table] ?? own.slice(0, 1).map((path) => ({ path }))).map(({ path, ...how }) => {
        const [endpoint = "", ...names] = path.split(".");
        const field = names.join(".");
        const op = fieldOf(endpoint, field)?.array ? ("any" as const) : ("eq" as const);
        const only = "only" in how ? how.only?.flatMap((key) => named(key)?.id ?? []) : undefined;
        const base = opening(endpoint);
        return {
          endpoint,
          field,
          op,
          ...(only ? { only } : {}),
          query: {
            ...base,
            where: [{ id: 1, field, op, values: [String(only?.[0] ?? picked.id)] }],
            sort: ("sort" in how && how.sort) || base.sort,
          },
        };
      });
      return {
        name,
        table,
        about: leads[table] ?? "",
        used: own,
        values,
        by: long ? ("key" as const) : ("id" as const),
        first: long ? top.map((r) => r.id) : [],
        picked,
        translated: translated(table),
        uses,
      };
    })
    .toSorted((a, b) => az.compare(a.name, b.name));
}
let all: Promise<Enum[]> | undefined;

/** The enums igdb-kit exports, from A to Z: what they describe comes first in their names. */
export const enums = () => (all ??= read());
/** The enum made from a table, when igdb-kit exports one. */
export const enumOf = async (table: string) => (await enums()).find((e) => e.table === table);

/** The values of a list short enough to be read in the field that holds it, up to the fifteen types of a game. */
const FEW = 15;
/** What a field can hold: the values of an enum igdb-kit exports, or the field above it that has the same. */
export type Held = { name: string; values: [key: string, id: number][] } | { as: string };

/** The few values IGDB fixes without a table of their own: who votes for an award. 0 is its word for none. */
function fixed(endpoint: string, field: string) {
  const { entity, fields: own } = endpointSchema(endpoint as never);
  const values = own.find((f) => f.name === field)?.values;
  if (!values) return;
  const name = `${entity}${field.replace(/(?:^|_)(\w)/g, (_, c: string) => c.toUpperCase())}Enum`;
  if (!(name in generated)) throw new Error(`igdb-kit exports no ${name} for ${endpoint}.${field}`);
  return {
    name,
    values: Object.entries(values).filter(([key]) => !key.endsWith("_NULL")) as [string, number][],
  };
}

/** What each field of a table can hold, where that is a short list. */
export async function heldIn(endpoint: string): Promise<Record<string, Held>> {
  const held: Record<string, Held> = {};
  const first = new Map<string, string>();
  for (const f of ordered(endpoint)) {
    if (f.deprecated || f.empty) continue;
    const e = f.endpoint && (await enumOf(f.endpoint));
    const list = e
      ? { name: e.name, values: e.values.map((v) => [v.key, v.id] as [string, number]) }
      : fixed(endpoint, f.name);
    if (!list || list.values.length > FEW) continue;
    const above = first.get(list.name);
    held[f.name] = above ? { as: above } : list;
    if (!above) first.set(list.name, f.name);
  }
  return held;
}

/** What the page of the enums says before their list, on the site and in its Markdown. */
export const ENUMS_INTRO = `# Enums

IGDB stores a genre, a platform or a status as a number. igdb-kit names each one: \`Genre.Adventure\` is 31, typed, with no request to look it up.

\`\`\`ts
import { Platform } from "igdb-kit";

await igdb.games.select("name").where((g) => g.platforms.any(Platform.PlayStation5));
\`\`\`

To show one in the reader's language, [\`label("genres", 31, "fr")\`](/functions/languages#label) gives “Aventure”.
`;
