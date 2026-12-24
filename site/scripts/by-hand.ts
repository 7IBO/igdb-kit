// What the tabs over an example show beside igdb-kit's code, in data/by-hand.json:
//
//   TWITCH_CLIENT_ID=… TWITCH_CLIENT_SECRET=… bun scripts/by-hand.ts
//
// Each example runs on IGDB as igdb-kit writes it, then without igdb-kit, and
// nothing is written unless the two give the same answer. lib/by-hand.test.ts
// says when an example, or its code by hand, is to be run again.
import { isDeepStrictEqual } from "node:util";
import { createIGDB, type IGDBClient, LocalLimiter } from "../../packages/igdb-kit/src/index.ts";
import { BY_HAND } from "../lib/by-hand.ts";
import { fetchCode, readable } from "../lib/code.ts";
import { DEMOS } from "../lib/demos.ts";
import { EXAMPLES } from "../lib/examples.gen.ts";
import type { Kept } from "../lib/ways.ts";
import { keyOf, run } from "./hand-run.ts";

const API = "https://api.igdb.com/v4/";
const clientId = process.env.TWITCH_CLIENT_ID;
const clientSecret = process.env.TWITCH_CLIENT_SECRET;
if (!clientId || !clientSecret) throw new Error("Set TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET");
/** IGDB takes 4 requests a second, whoever sends them. */
const limiter = new LocalLimiter();

type Sent = { path: string; body: string; answer: unknown };
const said = (sent: Sent[]) =>
  sent.map(({ path, body }) => ({ path, body: readable(body.replace(/\s+/g, " ").trim()) }));
/** The network, writing down each request to IGDB with its answer. */
const network = (sent: Sent[]) => async (url: string, init?: RequestInit) => {
  if (!url.startsWith(API)) return fetch(url, init);
  const done = await limiter.acquire();
  const res = await fetch(url, init).finally(done);
  const body = String(init?.body ?? "");
  if (!res.ok) throw new Error(`${res.status} for ${body}\n${await res.text()}`);
  sent.push({ path: url.slice(API.length), body, answer: await res.clone().json() });
  return res;
};

const twitch = await fetch("https://id.twitch.tv/oauth2/token", {
  method: "POST",
  body: new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: "client_credentials",
  }),
});
// Where the code of the pages reads it, in this process alone.
process.env.IGDB_TOKEN = ((await twitch.json()) as { access_token: string }).access_token;

type Gives = NonNullable<Kept["gives"]>;
/** What igdb-kit makes of the answer to its one request, when it gives it as it is. */
function givesOf(kit: unknown, rows: unknown): Gives | undefined {
  if (isDeepStrictEqual(kit, rows)) return "list";
  if (kit && isDeepStrictEqual(kit, (rows as unknown[])[0])) return "first";
  return typeof kit === "number" && kit === (rows as { count?: number }).count ? "count" : undefined;
}
/** Several expressions give a list of values here, an object of them in the example that runs. */
const listed = (kit: unknown, hand: unknown) =>
  Array.isArray(hand) && kit && !Array.isArray(kit) ? Object.values(kit) : kit;

const alone: string[] = [];
const wrong: string[] = [];
async function keep(name: string, example: { run: (igdb: IGDBClient) => Promise<unknown> }) {
  const sent: Sent[] = [];
  const igdb = createIGDB({
    clientId: clientId as string,
    accessToken: process.env.IGDB_TOKEN as string,
    // Each query leaves by itself: grouped, their bodies are not those a reader would send.
    autoBatch: false,
    limiter: { acquire: async () => () => {}, reportRateLimited: () => limiter.reportRateLimited() },
    fetch: network(sent),
  });
  const got = await example.run(igdb);
  const kit = got instanceof Map ? Object.fromEntries(got) : got;
  const hand = BY_HAND[name];
  const [only, more] = sent;
  const gives = hand || !only || more ? undefined : givesOf(kit, only.answer);
  if (!hand && !gives) return void alone.push(name);
  const code =
    hand?.code ??
    fetchCode(
      { endpoint: (only as Sent).path.replace(/\/count$/, ""), returns: gives as Gives },
      readable((only as Sent).body),
    );
  const own: Sent[] = [];
  const mine = await run(code, network(own));
  const [a, b] = hand?.same?.(kit, mine) ?? [listed(kit, mine), mine];
  if (!isDeepStrictEqual(a, b))
    wrong.push([name, `igdb-kit ${JSON.stringify(a)}`, `by hand ${JSON.stringify(b)}`].join("\n  "));
  const asked = said(own);
  return {
    key: await keyOf(name),
    ...(gives ? { gives } : {}),
    sent: asked,
    ...(isDeepStrictEqual(asked, said(sent)) ? {} : { apart: true as const }),
  };
}

const examples = [
  ...Object.entries(DEMOS),
  ...Object.entries(EXAMPLES).map(([name, x]) => [`fn-${name}`, x] as const),
];
// Side by side, as the limiter spaces their requests.
const all = await Promise.all(examples.map(async ([name, x]) => [name, await keep(name, x)] as const));
const kept = all.filter(([, x]) => x);
console.log(`${kept.length} examples have their tabs. With igdb-kit alone: ${alone.join(", ")}`);
if (wrong.length) {
  console.error(`\n${wrong.length} give another answer without igdb-kit:\n${wrong.join("\n")}`);
  process.exit(1);
}
const file = new URL("../data/by-hand.json", import.meta.url);
await Bun.write(file, `${JSON.stringify(Object.fromEntries(kept), null, 2)}\n`);
console.log("data/by-hand.json is written");
