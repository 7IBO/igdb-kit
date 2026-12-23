// The files the browser reads once, on demand: the whole schema, for the
// fields of linked tables, and the reference tables shipped with igdb-kit
// (both written by scripts/prebuild.ts).
import type { FieldInfo } from "./query";

const load = (path: string): Promise<unknown> => fetch(`/${path}`).then((r) => (r.ok ? r.json() : null));

let schemaP: Promise<Record<string, FieldInfo[]>> | null = null;
export function schema() {
  schemaP ??= load("schema.json")
    .then((raw) => raw as Record<string, [string, string, number, string, string, number][]>)
    .then((raw) =>
      Object.fromEntries(
        Object.entries(raw).map(([e, list]) => [
          e,
          list.map(([name, type, array, endpoint, description, deprecated]) => ({
            name,
            type,
            array: array === 1,
            endpoint: endpoint || undefined,
            description,
            deprecated: deprecated === 1,
          })),
        ]),
      ),
    );
  return schemaP;
}

export type RefRow = { id: number; [k: string]: unknown };
let refP: Promise<Record<string, RefRow[]>> | null = null;
export function refTables() {
  refP ??= load("ref.json") as Promise<Record<string, RefRow[]>>;
  return refP;
}
export function rowLabel(r: RefRow) {
  for (const k of [
    "name",
    "type",
    "status",
    "rating",
    "category",
    "description",
    "region",
    "format",
    "native_name",
  ]) {
    if (typeof r[k] === "string") return r[k] as string;
  }
  return String(r.id);
}
