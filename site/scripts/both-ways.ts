// The rows that lib/both-ways.ts reads, in data/both-ways.json:
//
//   TWITCH_CLIENT_ID=… TWITCH_CLIENT_SECRET=… bun scripts/both-ways.ts
//
// The test of lib/both-ways.ts then names each pair whose words no longer hold.
import { createIGDB } from "../../packages/igdb-kit/src/index.ts";
import { asked } from "../lib/both-rows.ts";

const clientId = process.env.TWITCH_CLIENT_ID;
const clientSecret = process.env.TWITCH_CLIENT_SECRET;
if (!clientId || !clientSecret) throw new Error("Set TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET");

const rows = Object.entries(asked(createIGDB({ clientId, clientSecret }))).map(
  async ([name, row]) => [name, await row] as const,
);
await Bun.write(
  new URL("../data/both-ways.json", import.meta.url),
  `${JSON.stringify(Object.fromEntries(await Promise.all(rows)), null, 2)}\n`,
);
console.log("data/both-ways.json is written");
