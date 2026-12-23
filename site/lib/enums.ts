import { readFile } from "node:fs/promises";
import path from "node:path";
import type { By, Value } from "@/components/client/values";
import { en } from "../../packages/igdb-kit/src/i18n/en.ts";
import { allEndpoints, fields, leads } from "./schema";
import { az, type RefRow, rowLabel } from "./tables";

export type Enum = {
  /** As igdb-kit exports it: Platform. */
  name: string;
  /** The table it is made from: platforms. */
  table: string;
  about: string;
  /** The fields that hold its values: games.platforms, the ones on games first. */
  used: string[];
  /** Its values, by id. */
  values: Value[];
  /** The most used of a long one, which its page of enums shows alone. */
  top: Value[];
  /** Whether igdb-kit names its values in several languages. */
  translated: boolean;
};

const read = (file: string) =>
  readFile(path.join(process.cwd(), "public", file), "utf8").then((text) => JSON.parse(text));

/** Past this many values, a reader looks for a name, and an enum is no longer shown whole among the others. */
export const LONG = 40;

/**
 * The rows of a reference table that igdb-kit names, and their order: IGDB's
 * own, by id, which goes from Released to Cancelled or from the exact day to
 * the year, and from A to Z for a long one.
 */
export function valuesOf(rows: RefRow[], keys: Record<string, string>): { values: Value[]; by: By } {
  const values = rows.flatMap((row) => {
    const key = keys[row.id];
    return key ? [{ key, id: row.id, label: rowLabel(row) }] : [];
  });
  return values.length > LONG
    ? { values: values.toSorted((a, b) => az.compare(a.key, b.key)), by: "key" }
    : { values: values.toSorted((a, b) => a.id - b.id), by: "id" };
}

/** Whether label() has names for a table: a platform has the same one everywhere. */
export const translated = (table: string) => table in en.labels;

/** The enums igdb-kit exports, from A to Z: what they describe comes first in their names. */
export async function enums(): Promise<Enum[]> {
  const consts: Record<string, { name: string; keys: Record<string, string> }> = await read("consts.json");
  const rows: Record<string, RefRow[]> = await read("ref.json");
  const used = new Map<string, string[]>();
  for (const endpoint of allEndpoints.toSorted((a, b) => Number(b === "games") - Number(a === "games")))
    for (const field of fields(endpoint))
      if (field.endpoint && consts[field.endpoint])
        used.set(field.endpoint, [...(used.get(field.endpoint) ?? []), `${endpoint}.${field.name}`]);
  return Object.entries(consts)
    .map(([table, { name, keys }]) => {
      const { values } = valuesOf(rows[table] ?? [], keys);
      const place = new Map(rows[table]?.flatMap((r) => (r.top ? [[r.id, r.top]] : [])));
      return {
        name,
        table,
        about: leads[table] ?? "",
        used: used.get(table) ?? [],
        values: values.toSorted((a, b) => a.id - b.id),
        top: values
          .filter((v) => place.has(v.id))
          .toSorted((a, b) => (place.get(a.id) ?? 0) - (place.get(b.id) ?? 0)),
        translated: translated(table),
      };
    })
    .toSorted((a, b) => az.compare(a.name, b.name));
}
