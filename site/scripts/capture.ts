// Preview only: captures a sample of real IGDB rows so that Try it can run
// without a relay. The real site sends queries to /api/try instead.

import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createIGDB } from "../../packages/igdb-kit/src/index.ts";
import { endpointNames, endpointSchema } from "../../packages/igdb-kit/src/schema/index.ts";

const igdb = createIGDB({
  clientId: process.env.TWITCH_CLIENT_ID ?? process.env.CLIENT_ID ?? "",
  clientSecret: process.env.TWITCH_CLIENT_SECRET ?? process.env.CLIENT_SECRET ?? "",
});
const out = fileURLToPath(new URL("../public/sample/", import.meta.url));
await mkdir(out, { recursive: true });
const rows: Record<string, Map<number, unknown>> = {};
const put = (ep: string, list: { id: number }[]) => {
  rows[ep] ??= new Map();
  for (const r of list) rows[ep].set(r.id, r);
};
const byIds = async (ep: string, ids: number[]) => {
  const todo = [...new Set(ids)].filter((id) => !rows[ep]?.has(id));
  for (let i = 0; i < todo.length; i += 500) {
    const chunk = todo.slice(i, i + 500);
    const list = await igdb.raw<{ id: number }[]>(
      ep,
      `fields *; where id = (${chunk.join(",")}); limit 500;`,
    );
    put(ep, list);
  }
};
const refsOf = (ep: string) => endpointSchema(ep as never).fields.filter((f) => f.endpoint);

const games = await igdb.raw<Record<string, unknown>[]>(
  "games",
  "fields *; where total_rating_count > 40 & cover != null & game_type = (0,8,9,10); sort total_rating_count desc; limit 500;",
);
put("games", games as { id: number }[]);
// One level of linked rows for every game field that points to a table.
for (const f of refsOf("games")) {
  if (f.endpoint === "games") continue;
  const ids = games.flatMap((g) => {
    const v = g[f.name];
    return Array.isArray(v) ? v : v == null ? [] : [v];
  }) as number[];
  if (ids.length) await byIds(f.endpoint!, ids);
  console.log("games.", f.name, "->", f.endpoint, rows[f.endpoint!]?.size ?? 0);
}
// Second level for the links people expand most.
const second: [string, string][] = [
  ["involved_companies", "company"],
  ["release_dates", "platform"],
  ["platforms", "platform_logo"],
  ["companies", "logo"],
];
for (const [ep, field] of second) {
  const f = refsOf(ep).find((x) => x.name === field)!;
  const ids = [...(rows[ep]?.values() ?? [])]
    .map((r) => (r as Record<string, number>)[field])
    .filter(Boolean);
  await byIds(f.endpoint!, ids);
}
// Every other endpoint gets a first page, so that its Try it answers too.
for (const ep of endpointNames) {
  if ((rows[ep]?.size ?? 0) >= 50) continue;
  try {
    put(ep, await igdb.raw<{ id: number }[]>(ep, "fields *; sort id asc; limit 100;"));
  } catch (e) {
    console.log("skip", ep, (e as Error).message.slice(0, 80));
  }
}
const index: Record<string, number> = {};
for (const [ep, m] of Object.entries(rows)) {
  index[ep] = m.size;
  await writeFile(`${out}${ep}.json`, JSON.stringify([...m.values()]));
}
await writeFile(`${out}index.json`, JSON.stringify({ capturedAt: new Date().toISOString(), counts: index }));
console.log(index);
