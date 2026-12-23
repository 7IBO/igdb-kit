// How many rows IGDB fills each field on: one count per field, ten in a
// multiquery, about 20 seconds. Run by hand with the Twitch credentials,
// `bun scripts/fill.ts`; the site reads data/fill.json, dated.

import { writeFile } from "node:fs/promises";
import { createIGDB } from "../../packages/igdb-kit/src/index.ts";
import { allEndpoints, fields } from "../lib/schema.ts";

const { TWITCH_CLIENT_ID: clientId, TWITCH_CLIENT_SECRET: clientSecret } = process.env;
if (!clientId || !clientSecret) throw new Error("Set TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET.");
const igdb = createIGDB({ clientId, clientSecret });

const asked = allEndpoints
  .filter((e) => e !== "search")
  .flatMap((endpoint) => [
    { endpoint, field: "" },
    ...fields(endpoint)
      .filter((f) => !f.deprecated && f.name !== "id")
      .map((f) => ({ endpoint, field: f.name })),
  ]);
const rows: Record<string, number> = {};
const filled: Record<string, Record<string, number>> = {};
const run = async (list: typeof asked) => {
  const body = list
    .map((x, i) => `query ${x.endpoint}/count "${i}" {${x.field ? ` where ${x.field} != null; ` : " "}};`)
    .join("\n");
  const answer = (await igdb.raw("multiquery", body)) as unknown as { name: string; count: number }[];
  for (const a of answer) {
    const x = list[Number(a.name)];
    if (!x) continue;
    if (x.field) filled[x.endpoint] = { ...filled[x.endpoint], [x.field]: a.count };
    else rows[x.endpoint] = a.count;
  }
};
const batches: (typeof asked)[] = [];
for (let i = 0; i < asked.length; i += 10) batches.push(asked.slice(i, i + 10));
await Promise.all(batches.map(run));

// How many rows a list of games holds, on the 500 games with the most
// ratings: the ones people try. Every id costs little, every object does not.
const lists = fields("games").filter((f) => f.array && f.endpoint && !f.deprecated);
const known = (await igdb.raw(
  "games",
  `fields ${lists.map((f) => f.name).join(",")}; where total_rating_count != null; sort total_rating_count desc; limit 500;`,
)) as unknown as Record<string, number[] | undefined>[];
const usual = Object.fromEntries(
  lists.flatMap((f) => {
    const sizes = known.flatMap((g) => g[f.name]?.length ?? []).sort((a, b) => a - b);
    return sizes.length ? [[f.name, [sizes[sizes.length >> 1], sizes.at(-1)]]] : [];
  }),
);

// In the schema's order, so that a new measure changes numbers alone.
const out = Object.fromEntries(
  allEndpoints
    .filter((e) => rows[e] !== undefined)
    .map((e) => [
      e,
      {
        rows: rows[e],
        ...(e === "games" ? { usual } : {}),
        filled: Object.fromEntries(
          fields(e).flatMap((f) => {
            const n = filled[e]?.[f.name];
            return n === undefined ? [] : [[f.name, n]];
          }),
        ),
      },
    ]),
);
await writeFile(
  new URL("../data/fill.json", import.meta.url),
  `${JSON.stringify({ measured: new Date().toISOString().slice(0, 10), tables: out }, null, 1)}\n`,
);
console.log(`${asked.length} counts written to data/fill.json`);
