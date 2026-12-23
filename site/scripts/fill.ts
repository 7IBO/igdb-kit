// What IGDB holds, measured: how many rows it fills each field on, how long
// its lists are and what a field weighs in an answer, and the platforms and
// genres games use most. About 200 requests, a minute. Run by hand with the
// Twitch credentials, `bun scripts/fill.ts`; the site reads data/fill.json,
// dated.

import { writeFile } from "node:fs/promises";
import refs from "../../packages/igdb-kit/codegen/reference-tables.json";
import { createIGDB } from "../../packages/igdb-kit/src/index.ts";
import { allEndpoints, fields } from "../lib/schema.ts";

const { TWITCH_CLIENT_ID: clientId, TWITCH_CLIENT_SECRET: clientSecret } = process.env;
if (!clientId || !clientSecret) throw new Error("Set TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET.");
const igdb = createIGDB({ clientId, clientSecret });
const tables = allEndpoints.filter((e) => e !== "search");
const live = (e: string) => fields(e).filter((f) => !f.deprecated && f.name !== "id");

/** Counts rows, ten questions in a request. */
async function counts(asked: { endpoint: string; where: string }[]) {
  const out: number[] = [];
  await Promise.all(
    Array.from({ length: Math.ceil(asked.length / 10) }, async (_, b) => {
      const body = asked
        .slice(b * 10, b * 10 + 10)
        .map((x, i) => `query ${x.endpoint}/count "${i}" { ${x.where && `where ${x.where}; `}};`)
        .join("\n");
      const answer = (await igdb.raw("multiquery", body)) as unknown as { name: string; count: number }[];
      for (const a of answer) out[b * 10 + Number(a.name)] = a.count;
    }),
  );
  return out;
}

const asked = tables.flatMap((endpoint) => [
  { endpoint, field: "", where: "" },
  ...live(endpoint).map((f) => ({ endpoint, field: f.name, where: `${f.name} != null` })),
]);
const filled: Record<string, Record<string, number>> = {};
const rows: Record<string, number> = {};
(await counts(asked)).forEach((n, i) => {
  const { endpoint, field } = asked[i] as (typeof asked)[number];
  if (field) filled[endpoint] = { ...filled[endpoint], [field]: n };
  else rows[endpoint] = n;
});

// The rows people try: the 500 games with the most ratings, then the rows
// those link to, table after table. A company of theirs published hundreds
// of games, where the usual one published two.
type Row = Record<string, unknown> & { id: number };
const MOST = 500;
const sample: Record<string, Row[]> = {};
const wanted = new Map<string, Set<number>>();
const reach = (e: string) => {
  for (const f of live(e)) {
    if (!f.endpoint || sample[f.endpoint]) continue;
    const ids = wanted.get(f.endpoint) ?? new Set<number>();
    for (const r of sample[e] ?? []) for (const id of [r[f.name] ?? []].flat() as number[]) ids.add(id);
    wanted.set(f.endpoint, ids);
  }
};
const readTable = async (e: string, where: string) => {
  // A paid tier's table answers 403.
  sample[e] = (await igdb.raw(e, `fields *; ${where} limit ${MOST};`).catch(() => [])) as unknown as Row[];
};
await readTable("games", "where total_rating_count != null; sort total_rating_count desc;");
reach("games");
for (;;) {
  const next = [...wanted].filter(([e, ids]) => !sample[e] && ids.size);
  if (!next.length) break;
  // An even pick among them: the first ids are the oldest rows.
  await Promise.all(
    next.map(([e, ids]) => {
      const step = Math.max(1, ids.size / MOST);
      const pick = Array.from({ length: Math.min(MOST, ids.size) }, (_, i) => [...ids][Math.floor(i * step)]);
      return readTable(e, `where id = (${pick.join(",")});`);
    }),
  );
  for (const [e] of next) reach(e);
}
await Promise.all(tables.filter((e) => !sample[e]).map((e) => readTable(e, "")));

/** Of a list, on the sampled rows that have one: its usual size, its longest, and the mean over every row. */
const lists = (e: string) =>
  Object.fromEntries(
    live(e)
      .filter((f) => f.array && f.endpoint)
      .flatMap((f) => {
        const sizes = (sample[e] ?? []).flatMap((r) => (r[f.name] as unknown[] | undefined)?.length ?? []);
        if (!sizes.length) return [];
        sizes.sort((a, b) => a - b);
        const mean = sizes.reduce((a, b) => a + b, 0) / (sample[e] as Row[]).length;
        return [[f.name, [sizes[sizes.length >> 1], sizes.at(-1), Math.round(mean * 10) / 10]]];
      }),
  );

/** What a field weighs in a row, in bytes, its name included. */
const weights = (e: string) =>
  Object.fromEntries(
    live(e).flatMap((f) => {
      const all = (sample[e] ?? []).reduce(
        (n, r) => (r[f.name] === undefined ? n : n + JSON.stringify(r[f.name]).length + f.name.length + 4),
        0,
      );
      return all ? [[f.name, Math.round(all / (sample[e] as Row[]).length)]] : [];
    }),
  );

// The reference tables games use, the most used rows first: in id order the
// list of platforms opened on Linux, the Nintendo 64 and the Wii. Counted on
// the games of the last five years, or the PlayStation 2 comes before the 5.
// The reasons of an age rating are a long list too, held by the ratings.
const since = Math.floor(Date.now() / 1000) - 5 * 365 * 86_400;
const used: Record<string, number[]> = {};
const holders = [
  ...live("games").map((f) => ({ endpoint: "games", f, and: ` & first_release_date > ${since}` })),
  ...live("age_ratings")
    .filter((f) => f.name === "rating_content_descriptions")
    .map((f) => ({ endpoint: "age_ratings", f, and: "" })),
];
for (const { endpoint, f, and } of holders) {
  const own = f.endpoint && (refs as unknown as Record<string, Row[]>)[f.endpoint];
  if (!own || !f.endpoint) continue;
  const n = await counts(own.map((r) => ({ endpoint, where: `${f.name} = (${r.id})${and}` })));
  used[f.endpoint] = own
    .map((r, i) => ({ id: r.id, n: n[i] ?? 0 }))
    .filter((x) => x.n)
    .sort((a, b) => b.n - a.n)
    .map((x) => x.id);
}

// In the schema's order, so that a new measure changes numbers alone.
const out = Object.fromEntries(
  tables
    .filter((e) => rows[e] !== undefined)
    .map((e) => [
      e,
      {
        rows: rows[e],
        lists: lists(e),
        bytes: weights(e),
        filled: Object.fromEntries(
          live(e)
            .flatMap((f) => filled[e]?.[f.name] ?? -1)
            .map((n, i) => [live(e)[i]?.name, n]),
        ),
      },
    ]),
);
await writeFile(
  new URL("../data/fill.json", import.meta.url),
  `${JSON.stringify({ measured: new Date().toISOString().slice(0, 10), used, tables: out }, null, 1)}\n`,
);
console.log(`${asked.length} counts and ${tables.length} tables written to data/fill.json`);
