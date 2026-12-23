import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Value } from "@/components/values";
import { allEndpoints, fields, leads } from "./schema";
import { type RefRow, rowLabel } from "./tables";

export type Enum = {
  /** As igdb-kit exports it: Platform. */
  name: string;
  /** The table it is made from: platforms. */
  table: string;
  about: string;
  /** The fields that hold its values: games.platforms, the ones on games first. */
  used: string[];
  /** Its values, from A to Z. */
  values: Value[];
  /** The most used of a long one, which its page of enums shows alone. */
  top: Value[];
};

/** The order a reader looks for them in: by what they describe. A test keeps every enum in one group. */
const GROUPS: [string, string[]][] = [
  ["Games", ["game_types", "game_statuses", "genres", "themes", "game_modes", "player_perspectives"]],
  ["Platforms", ["platforms", "platform_types", "platform_families"]],
  ["Releases", ["release_date_statuses", "release_date_regions", "date_formats", "game_release_formats"]],
  ["Languages and regions", ["languages", "language_support_types", "regions"]],
  [
    "Age ratings",
    [
      "age_rating_organizations",
      "age_rating_categories",
      "age_rating_content_descriptions_v2",
      "age_rating_content_description_types",
    ],
  ],
  ["Images", ["image_types", "artwork_types"]],
  ["Links and popularity", ["website_types", "external_game_sources", "popularity_types"]],
  ["Series", ["collection_types", "collection_membership_types", "collection_relation_types"]],
  ["Companies", ["company_types", "company_statuses", "company_sizes"]],
  ["Characters and events", ["character_genders", "character_species", "network_types"]],
];

const read = (file: string) =>
  readFile(path.join(process.cwd(), "public", file), "utf8").then((text) => JSON.parse(text));

/** The rows of a reference table that igdb-kit names. */
export const valuesOf = (rows: RefRow[], keys: Record<string, string>): Value[] =>
  rows.flatMap((row) => {
    const key = keys[row.id];
    return key ? [{ key, id: row.id, label: rowLabel(row) }] : [];
  });

/** The enums igdb-kit exports, by group. */
export async function enums(): Promise<{ label: string; enums: Enum[] }[]> {
  const consts: Record<string, { name: string; keys: Record<string, string> }> = await read("consts.json");
  const rows: Record<string, RefRow[]> = await read("ref.json");
  const used = new Map<string, string[]>();
  for (const endpoint of allEndpoints.toSorted((a, b) => Number(b === "games") - Number(a === "games")))
    for (const field of fields(endpoint))
      if (field.endpoint && consts[field.endpoint])
        used.set(field.endpoint, [...(used.get(field.endpoint) ?? []), `${endpoint}.${field.name}`]);
  const one = (table: string): Enum => {
    const { name, keys } = consts[table] ?? { name: table, keys: {} };
    const own = rows[table] ?? [];
    const values = valuesOf(own, keys);
    const top = own.filter((r) => r.top).toSorted((a, b) => (a.top ?? 0) - (b.top ?? 0));
    return {
      name,
      table,
      about: leads[table] ?? "",
      used: used.get(table) ?? [],
      values,
      top: valuesOf(top, keys),
    };
  };
  return GROUPS.map(([label, tables]) => ({ label, enums: tables.map(one) }));
}
