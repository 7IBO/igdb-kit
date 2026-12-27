// Writes the files the browser reads on demand: the whole schema (for linked
// fields in select) and the reference tables shipped with igdb-kit.

import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import tables from "../../packages/igdb-kit/codegen/reference-tables.json";
import { functions } from "../../packages/igdb-kit/scripts/functions/read.ts";
import { createLabels, en } from "../../packages/igdb-kit/src/i18n/index.ts";
import { imageUrl } from "../../packages/igdb-kit/src/images.ts";
import { PICTURES } from "../lib/covers.ts";
import { ordered } from "../lib/order.ts";
import { allEndpoints, USED } from "../lib/schema.ts";
import { az, rowLabel } from "../lib/tables.ts";
import { byHand, runnable } from "./examples.ts";

const pub = fileURLToPath(new URL("../public/", import.meta.url));
// Every file of it is written here, so git holds no such folder.
await mkdir(pub, { recursive: true });
const schema: Record<string, unknown[]> = {};
for (const e of allEndpoints) {
  schema[e] = ordered(e).map((f) => [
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
    f.empty ? 1 : 0,
  ]);
}
await writeFile(`${pub}schema.json`, JSON.stringify(schema));
// The generated enum of each reference table (Platform.PlayStation5),
// read from igdb-kit's generated schema, so that the code shown uses it as
// igdb-kit's conventions ask: { platforms: { name: "Platform", keys: { 167: "PlayStation5" } } }.
const src = await Bun.file(
  new URL("../../packages/igdb-kit/src/generated/schema.ts", import.meta.url),
).text();
const consts: Record<string, { name: string; keys: Record<number, string> }> = {};
for (const m of src.matchAll(
  /Ids of the `(\w+)` reference table[\s\S]*?export const (\w+): Constants<[^>]+> = \{([\s\S]*?)\n\};/g,
)) {
  const keys: Record<number, string> = {};
  for (const k of m[3].matchAll(/^ {2}(\w+): (\d+),$/gm)) keys[Number(k[2])] = k[1];
  consts[m[1]] = { name: m[2], keys };
}
await writeFile(`${pub}consts.json`, JSON.stringify(consts));

// The rows from A to Z: a list of names alone, like a condition's, shows no
// other order. A name is the one igdb-kit's label() gives, "Worldwide" where
// IGDB writes "worldwide".
const labels = createLabels([en]);
/** Rows past which a list opens on the most used: 219 platforms, against 23 genres. */
const LONG = 40;
const TOP = 12;
const ref = Object.fromEntries(
  Object.entries(tables as unknown as Record<string, ({ id: number } & Record<string, unknown>)[]>).map(
    ([t, rows]) => {
      const most = rows.length > LONG ? (USED[t]?.slice(0, TOP) ?? []) : [];
      const named = rows.map((row) => {
        const label = labels.label(t as "genres", row.id, "en");
        const key = consts[t]?.keys[row.id] ?? "";
        const by = t.startsWith("age_rating_c") && /^([A-Z]+)_/.exec(key)?.[1];
        const top = most.indexOf(row.id);
        return {
          ...row,
          ...(label && label !== rowLabel(row) ? { label } : {}),
          // Five organizations have a "Violence", three a "12".
          ...(by ? { by } : {}),
          ...(top >= 0 ? { top: top + 1 } : {}),
        };
      });
      const word = (row: { id: number }) => consts[t]?.keys[row.id] ?? rowLabel(row);
      return [t, named.toSorted((a, b) => az.compare(word(a), word(b)))];
    },
  ),
);
await writeFile(`${pub}ref.json`, JSON.stringify(ref));

// The day of each version on npm, for the changelog. A
// build without the network shows the versions without their day.
const time = await fetch("https://registry.npmjs.org/igdb-kit", {
  cache: "no-store",
  signal: AbortSignal.timeout(5000),
})
  .then(async (r) => ((await r.json()) as { time?: Record<string, string> }).time ?? {})
  .catch(() => ({}));
await writeFile(`${pub}npm.json`, JSON.stringify(time));

// The pictures of the comparison page (lib/covers.ts), served by the docs:
// loaded from IGDB, they would tell it who opens the page. They are not ours to
// publish with the code, so each build asks for them. The page draws a cover
// without its picture full and plain: IGDB's pictures never stop a build.
await mkdir(`${pub}covers`, { recursive: true });
const plain = await Promise.all(
  PICTURES.map(async (id) => {
    const file = `${pub}covers/${id}.jpg`;
    if (existsSync(file)) return false;
    const picture = await fetch(imageUrl(id, "cover_small"), { signal: AbortSignal.timeout(5000) })
      .then(async (r) => (r.ok && r.headers.get("content-type") === "image/jpeg" ? r.bytes() : null))
      .catch(() => null);
    if (picture?.length) await writeFile(file, picture);
    return !picture?.length;
  }),
);
if (plain.includes(true))
  console.warn(
    `${plain.filter(Boolean).length} of the ${PICTURES.length} covers are drawn without their picture`,
  );

const fns = functions();
if (!fns.length) throw new Error("No function read from igdb-kit's source: its pages would be empty");
await writeFile(`${pub}functions.json`, JSON.stringify(fns));
const lib = fileURLToPath(new URL("../lib/", import.meta.url));
await writeFile(`${lib}examples.gen.ts`, await runnable());
await writeFile(`${lib}by-hand.gen.ts`, byHand());
console.log(
  `schema.json, ref.json, consts.json (${Object.keys(consts).length} tables) and functions.json (${fns.length}) written`,
);
