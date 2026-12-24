// Checks the generated schema against the live API, field by field:
//   - the type of every returned value matches the proto (string, number, boolean, id, arrays),
//   - every field the API returns is in the schema (or was removed on purpose),
//   - which fields are never filled (codegen/never-filled.json must list the same), and which
//     deprecated fields still are,
//   - how much each replaced field is filled next to its replacement: a replaced field filled more
//     than its replacement must stay (codegen/kept-deprecated.json), a kept one can go once its
//     replacement catches up.
//
//   TWITCH_CLIENT_ID=… TWITCH_CLIENT_SECRET=… bun run audit > audit.md
//
// Prints a Markdown report and exits with 1 when a type mismatch or an unknown field is found.
// About 700 count queries, batched into multiqueries: a few minutes at IGDB's rate limit.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createIGDB, endpoints, entities, removedFields } from "../src";

const { TWITCH_CLIENT_ID: clientId, TWITCH_CLIENT_SECRET: clientSecret } = process.env;
if (!clientId || !clientSecret) throw new Error("audit needs TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET");
const igdb = createIGDB({ clientId, clientSecret });

// JS type IGDB returns for each proto field: relations and enums come back as numeric ids.
const proto = readFileSync(join(import.meta.dir, "../codegen/igdbapi.proto"), "utf8");
const SCALAR_KIND: Record<string, string> = { string: "string", bool: "boolean", bytes: "string" };
const expected = new Map<string, string>();
for (const m of proto.matchAll(/^message (\w+) \{([\s\S]*?)^\}/gm)) {
  for (const f of (m[2] as string).matchAll(/^\s*(repeated\s+)?([\w.]+)\s+(\w+)\s*=/gm)) {
    const kind = SCALAR_KIND[f[2] as string] ?? "number";
    expected.set(`${m[1]}.${f[3]}`, f[1] ? `${kind}[]` : kind);
  }
}

/** Deprecated fields kept because IGDB fills them more than their replacement. */
const kept: Record<string, Record<string, { replacement: string }>> = JSON.parse(
  readFileSync(join(import.meta.dir, "../codegen/kept-deprecated.json"), "utf8"),
);

const kindOf = (v: unknown) => (Array.isArray(v) ? `${v.length ? typeof v[0] : "number"}[]` : typeof v);
const count = (path: string, where: string) =>
  igdb
    .raw(`${path}/count` as never, where ? `where ${where};` : "")
    .then((r) => (r as { count: number }).count);

/** The fields the docs and igdb.md say hold nothing, by endpoint. */
const knownEmpty: Record<string, Record<string, string | null>> = JSON.parse(
  readFileSync(join(import.meta.dir, "../codegen/never-filled.json"), "utf8"),
);

const errors: string[] = [];
const never: string[] = [];
const deprecatedAlive: string[] = [];
const replacements: string[] = [];
const skipped: string[] = [];
let checked = 0;

for (const [endpoint, { entity }] of Object.entries(endpoints)) {
  const fields = Object.keys(entities[entity] ?? {}).filter((f) => f !== "id");
  let total: number;
  try {
    total = await count(endpoint, "");
  } catch (error) {
    skipped.push(`\`${endpoint}\`: ${(error as Error).name}`);
    continue;
  }
  if (total === 0) continue;
  const [filled, sample] = await Promise.all([
    Promise.all(fields.map((f) => count(endpoint, `${f} != null`))),
    Promise.all(
      ["asc", "desc"].map((d) => igdb.raw(endpoint as never, `fields *; sort id ${d}; limit 200;`)),
    ).then((pages) => pages.flat() as Record<string, unknown>[]),
  ]);
  fields.forEach((field, i) => {
    checked++;
    const known = field in (knownEmpty[endpoint] ?? {});
    if (filled[i] === 0) never.push(`\`${endpoint}.${field}\``);
    if (filled[i] === 0 && !known)
      errors.push(`\`${endpoint}.${field}\` holds nothing on any row: add it to codegen/never-filled.json`);
    if (filled[i] !== 0 && known)
      errors.push(`\`${endpoint}.${field}\` is filled now: drop it from codegen/never-filled.json`);
    const want = expected.get(`${entity}.${field}`);
    const got = new Set(
      sample
        .map((row) => row[field])
        .filter((v) => v !== undefined)
        .map(kindOf),
    );
    for (const kind of got) {
      if (kind !== want) errors.push(`\`${endpoint}.${field}\` is typed ${want} but IGDB returned ${kind}`);
    }
  });
  const removed = removedFields[entity] ?? {};
  const pairs = [
    ...Object.entries(removed).flatMap(([field, replacement]) =>
      replacement ? [{ field, replacement, status: "rejected" }] : [],
    ),
    ...Object.entries(kept[entity] ?? {}).map(([field, { replacement }]) => ({
      field,
      replacement,
      status: "kept",
    })),
  ];
  const fills = await Promise.all(
    pairs.map((p) =>
      Promise.all([count(endpoint, `${p.field} != null`), count(endpoint, `${p.replacement} != null`)]),
    ),
  );
  pairs.forEach(({ field, replacement, status }, i) => {
    const [old = 0, current = 0] = fills[i] ?? [];
    const share = (n: number) => `${((100 * n) / total).toFixed(1)}%`;
    const line = `\`${endpoint}.${field}\` ${share(old)}, \`${replacement}\` ${share(current)}`;
    replacements.push(`${line} (${status})`);
    if (status === "rejected" && old > current)
      errors.push(`${line}: the replaced field holds more, keep it (codegen/kept-deprecated.json)`);
    if (status === "kept" && current >= old)
      errors.push(`${line}: the replacement caught up, drop codegen/kept-deprecated.json's entry`);
  });
  for (const key of new Set(sample.flatMap((row) => Object.keys(row)))) {
    if (key === "id" || key in (entities[entity] ?? {})) continue;
    if (key in removed)
      deprecatedAlive.push(`\`${endpoint}.${key}\` (replaced by \`${removed[key] ?? "nothing"}\`)`);
    else errors.push(`\`${endpoint}.${key}\` is returned by IGDB but missing from the schema`);
  }
}

const list = (items: string[]) => (items.length ? items.map((i) => `- ${i}`).join("\n") : "- none");
const endpointCount = Object.keys(endpoints).length - skipped.length;
// The problems stay in view; the rest is the same every week unless IGDB starts or stops filling a
// field, so it is folded, each part saying what its list means.
console.log(`## Schema audit against the live API

${checked} fields checked on ${endpointCount} endpoints: on up to 400 rows of each (the first and last 200 by id), the type of each value IGDB returns and each field it returns, against igdb-kit's types.

${errors.length ? `**Problems to fix before merging:**\n\n${list(errors)}` : "No problem found."}

<details>
<summary>Standing report: fields IGDB never fills, replaced fields, fill rates (the lists change only when IGDB starts or stops filling a field; the rates move a little each week)</summary>

### Never filled

Fields of igdb-kit's types that IGDB leaves empty on every row. They stay in the types, since IGDB may fill them later.

${list(never)}

### Replaced fields IGDB still returns

IGDB replaced these fields but still sends them with \`fields *\`. igdb-kit leaves them out of its types and rejects them in a query: use the replacement.

${list(deprecatedAlive)}

### Replaced fields next to their replacement

The share of rows that hold the old field, then its replacement. "rejected": igdb-kit refuses the old field. "kept": igdb-kit still accepts it because IGDB fills it more than its replacement (codegen/kept-deprecated.json). A problem is raised when a rejected field holds more than its replacement, or a kept one no more.

${list(replacements)}

### Endpoints not checked

Endpoints the audit could not read, with the error's name. A TierError means IGDB does not open them to this account's tier; any other error is worth a look.

${list(skipped)}

</details>
`);
process.exit(errors.length ? 1 : 0);
