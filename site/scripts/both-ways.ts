// The rows that lib/both-ways.ts reads, in data/both-ways.json:
//
//   TWITCH_CLIENT_ID=… TWITCH_CLIENT_SECRET=… bun scripts/both-ways.ts
//
// Its test then says whether the page's words still hold of them.
import { createIGDB } from "../../packages/igdb-kit/src/index.ts";
import { asked } from "../lib/both-ways.ts";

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
