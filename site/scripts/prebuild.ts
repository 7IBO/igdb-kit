// Writes the files the browser reads on demand: the whole schema (for linked
// fields in select) and the reference tables shipped with igdb-kit.

import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import tables from "../../packages/igdb-kit/codegen/reference-tables.json";
import { allEndpoints, fields, USED } from "../lib/schema.ts";
import { functions, runnable } from "./functions.ts";

const pub = fileURLToPath(new URL("../public/", import.meta.url));
// Every file of it is written here, so git holds no such folder.
await mkdir(pub, { recursive: true });
const schema: Record<string, unknown[]> = {};
for (const e of allEndpoints) {
  schema[e] = fields(e).map((f) => [
    f.name,
    f.type,
    f.array ? 1 : 0,
    f.endpoint ?? "",
    f.description,
    f.deprecated ? 1 : 0,
    f.named ? 1 : 0,
    f.filled ?? 0,
    f.advice ?? "",
    f.use ?? "",
    f.lists ?? 0,
    f.bytes ?? 0,
  ]);
}
await writeFile(`${pub}schema.json`, JSON.stringify(schema));
// In the order games use them: by id, the list of platforms opened on Linux
// and the Nintendo 64. The rows no recent game uses keep IGDB's order, last.
const place = (table: string, id: number) => {
  const at = USED[table]?.indexOf(id) ?? -1;
  return at < 0 ? Number.MAX_SAFE_INTEGER : at;
};
const ref = Object.fromEntries(
  Object.entries(tables as unknown as Record<string, { id: number }[]>).map(([t, rows]) => [
    t,
    rows.toSorted((a, b) => place(t, a.id) - place(t, b.id)),
  ]),
);
await writeFile(`${pub}ref.json`, JSON.stringify(ref));

// The generated constants of each reference table (Platform.PlayStation5),
// read from igdb-kit's generated schema, so that the code shown uses them as
// igdb-kit's conventions ask: { platforms: { name: "Platform", keys: { 167: "PlayStation5" } } }.
const src = await Bun.file(
  new URL("../../packages/igdb-kit/src/generated/schema.ts", import.meta.url),
).text();
const consts: Record<string, { name: string; keys: Record<number, string> }> = {};
for (const m of src.matchAll(
  /Ids of the `(\w+)` reference table[\s\S]*?export const (\w+) = \{([\s\S]*?)\n\} as const;/g,
)) {
  const keys: Record<number, string> = {};
  for (const k of m[3].matchAll(/^ {2}(\w+): (\d+),$/gm)) keys[Number(k[2])] = k[1];
  consts[m[1]] = { name: m[2], keys };
}
await writeFile(`${pub}consts.json`, JSON.stringify(consts));
// The day of each version on npm, for the changelog. A
// build without the network shows the versions without their day.
const time = await fetch("https://registry.npmjs.org/igdb-kit", {
  cache: "no-store",
  signal: AbortSignal.timeout(5000),
})
  .then(async (r) => ((await r.json()) as { time?: Record<string, string> }).time ?? {})
  .catch(() => ({}));
await writeFile(`${pub}npm.json`, JSON.stringify(time));
const fns = functions();
await writeFile(`${pub}functions.json`, JSON.stringify(fns));
await writeFile(fileURLToPath(new URL("../lib/examples.gen.ts", import.meta.url)), runnable());
console.log(
  `schema.json, ref.json, consts.json (${Object.keys(consts).length} tables) and functions.json (${fns.length}) written`,
);
