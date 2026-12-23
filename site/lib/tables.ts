// The files the browser reads once, on demand: the whole schema, for the
// fields of linked tables, and the reference tables shipped with igdb-kit
// (both written by scripts/prebuild.ts).
import type { Consts } from "./code";
import type { FieldInfo } from "./query";

const load = (path: string): Promise<unknown> => fetch(`/${path}`).then((r) => (r.ok ? r.json() : null));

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
let schemaP: Promise<Record<string, FieldInfo[]>> | null = null;
export function schema() {
  schemaP ??= load("schema.json")
    .then((raw) => raw as Record<string, Row[]>)
    .then((raw) =>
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
  return schemaP;
}

/** The order of a list of names: "PlayStation 2" before "PlayStation 10", "_3DO" among the figures. */
export const az = new Intl.Collator("en", { numeric: true, ignorePunctuation: true });

export type RefRow = {
  id: number;
  /** igdb-kit's name for it, where IGDB's has a typo or no capital. */
  label?: string;
  /** Who gives this age rating: PEGI. */
  by?: string;
  /** Its place among the most used of a long table, from 1. */
  top?: number;
  [k: string]: unknown;
};
let refP: Promise<Record<string, RefRow[]>> | null = null;
export function refTables() {
  refP ??= load("ref.json") as Promise<Record<string, RefRow[]>>;
  return refP;
}
let constP: Promise<Consts> | null = null;
/** igdb-kit's enums, by reference table: ImageType.MainCover is image_types 8. */
export function constants() {
  constP ??= load("consts.json") as Promise<Consts>;
  return constP;
}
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
