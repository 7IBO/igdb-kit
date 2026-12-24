// The files the browser reads once, on demand: the whole schema, for the
// fields of linked tables, and the reference tables shipped with igdb-kit
// (both written by scripts/prebuild.ts).
import type { Value } from "./address";
import type { Consts } from "./code";
import type { Schema } from "./links";
import { once } from "./once";

type Row = [
  string,
  string,
  number,
  string,
  string,
  number,
  number,
  [number, number] | 0,
  string,
  string,
  [usual: number, most: number, mean: number] | 0,
  number,
  number,
];
export const schema = once(
  "schema.json",
  (raw: Record<string, Row[]>): Schema =>
    Object.fromEntries(
      Object.entries(raw).map(([e, list]) => [
        e,
        list.map(
          ([
            name,
            type,
            array,
            endpoint,
            description,
            deprecated,
            named,
            filled,
            advice,
            use,
            lists,
            bytes,
            empty,
          ]) => ({
            name,
            type,
            array: array === 1,
            endpoint: endpoint || undefined,
            description,
            deprecated: deprecated === 1,
            named: named === 1,
            filled: filled || undefined,
            advice: advice || undefined,
            use: use || undefined,
            lists: lists || undefined,
            bytes: bytes || undefined,
            empty: empty === 1,
          }),
        ),
      ]),
    ),
);

/** The order of a list of names: "PlayStation 2" before "PlayStation 10", "_3DO" among the figures. */
export const az = new Intl.Collator("en", { numeric: true, ignorePunctuation: true });

export type RefRow = {
  id: number;
  /** igdb-kit's name for it, where IGDB's has a typo or no capital. */
  label?: string;
  /** A platform's: PS5. Some have none. */
  abbreviation?: string | null;
  /** Who gives this age rating: PEGI. */
  by?: string;
  /** Its place among the most used of a long table, from 1. */
  top?: number;
  [k: string]: unknown;
};
export const refTables = once<Record<string, RefRow[]>>("ref.json");
/** igdb-kit's enums, by reference table: ImageType.MainCover is image_types 8. */
export const constants = once<Consts>("consts.json");
const LABELS = [
  "name",
  "type",
  "status",
  "rating",
  "category",
  "description",
  "region",
  "format",
  "native_name",
];
/** The field that names a row of a reference table: image_types has a name, website_types a type. */
export const labelKey = (r: RefRow) => LABELS.find((k) => typeof r[k] === "string");
export function rowLabel(r: RefRow): string {
  if (r.label) return r.label;
  const k = labelKey(r);
  return k ? (r[k] as string) : String(r.id);
}
/**
 * The rows of the enum a page is about, so that its form says PS5, not 167,
 * before ref.json is read. Only there are the names IGDB gives where igdb-kit
 * has its own, and the platform that has no constant.
 */
export const rowsOf = ({ values, first }: { values: Value[]; first: number[] }): RefRow[] =>
  [...values]
    .sort((a, b) => az.compare(a.key, b.key))
    .map((v) => ({ ...v, top: first.indexOf(v.id) + 1 || undefined }));
