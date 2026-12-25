// What the tabs over an example show beside igdb-kit's code, in data/by-hand.json:
//
//   TWITCH_CLIENT_ID=… TWITCH_CLIENT_SECRET=… bun scripts/by-hand.ts [names]
//
// Each example, or those named, runs on IGDB as the page writes it, with
// igdb-kit then without it, and nothing is written unless the two hold the
// same answer, whole. Where a few lines cannot give it, the requests of
// igdb-kit are kept. lib/by-hand.test.ts says when one is to be run again.
import { isDeepStrictEqual } from "node:util";
import { LocalLimiter } from "../../packages/igdb-kit/src/index.ts";
import { BY_HAND } from "../lib/by-hand.ts";
import { fetchCode, readable } from "../lib/code.ts";
import { DEMOS } from "../lib/demos.ts";
import { ALONE, KEPT, type Kept, written } from "../lib/ways.ts";
import { clientOn, codeOf, keyOf, kitScope, NAMES, run } from "./hand-run.ts";

const API = "https://api.igdb.com/v4/";
const clientId = process.env.TWITCH_CLIENT_ID;
const clientSecret = process.env.TWITCH_CLIENT_SECRET;
if (!clientId || !clientSecret) throw new Error("Set TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET");
/** IGDB takes 4 requests a second, whoever sends them. */
const limiter = new LocalLimiter();

type Sent = { path: string; body: string; answer: unknown };
/** The requests as the tab shows them. */
const said = (sent: Sent[]) => sent.map(({ path, body }) => ({ path, body: written(path, body) }));
/** Two requests for what is next leave at two seconds, and ask for the same. */
const same = (a: Sent[], b: Sent[]) => {
  const text = (sent: Sent[]) => JSON.stringify(said(sent)).replace(/\b\d{10}\b/g, "now");
  return text(a) === text(b);
};
/** The network, writing down each request to IGDB as it leaves, then its answer. */
const network = (sent: Sent[]) =>
  (async (url: string, init?: RequestInit) => {
    if (!url.startsWith(API)) return fetch(url, init);
    const own: Sent = { path: url.slice(API.length), body: String(init?.body ?? ""), answer: undefined };
    sent.push(own);
    const done = await limiter.acquire();
    const res = await fetch(url, init).finally(done);
    if (!res.ok) throw new Error(`${res.status} for ${own.body}\n${await res.text()}`);
    own.answer = await res.clone().json();
    return res;
  }) as typeof fetch;

const twitch = await fetch("https://id.twitch.tv/oauth2/token", {
  method: "POST",
  body: new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: "client_credentials",
  }),
});
const accessToken = ((await twitch.json()) as { access_token: string }).access_token;
// Where the code of the pages reads it, in this process alone.
process.env.IGDB_TOKEN = accessToken;
const credentials = { clientId, accessToken };

/** What igdb-kit makes of the answer to its one request, when it gives it as it is. */
function givesOf(kit: unknown, rows: unknown): Kept["gives"] {
  if (isDeepStrictEqual(kit, rows)) return "list";
  if (kit && isDeepStrictEqual(kit, (rows as unknown[])[0])) return "first";
  return typeof kit === "number" && kit === (rows as { count?: number }).count ? "count" : undefined;
}

const wrong: string[] = [];
/** The requests as the tab shows them, which stays true: more ids than a reader writes are the answer of a day. */
function shown(name: string, sent: Sent[]) {
  const all = said(sent);
  if (all.some(({ body }) => /\((?:\d+,){15}/.test(body)))
    wrong.push(`${name}: its requests hold the ids of a day. Apicalypse is not to show them`);
  return all;
}
/**
 * igdb-kit's own requests, for Apicalypse to show. One is shown without what
 * reads a list in pages: IGDB says whether it still gives the same rows.
 */
async function itsOwn(name: string, sent: Sent[]): Promise<Partial<Kept>> {
  const all = shown(name, sent);
  for (const [i, { path, body }] of all.entries()) {
    if (body === readable(sent[i]?.body ?? "")) continue;
    const again: Sent[] = [];
    await network(again)(API + path, {
      method: "POST",
      headers: { "Client-ID": credentials.clientId, Authorization: `Bearer ${accessToken}` },
      body,
    });
    if (!isDeepStrictEqual(again[0]?.answer, sent[i]?.answer))
      wrong.push([name, `other rows without its pages: ${body}`].join("\n  "));
  }
  const grouped: Sent[] = [];
  await run(await codeOf(name), kitScope(clientOn(network(grouped), credentials, { grouped: true })));
  const fewer = grouped.length === 1 ? "in one request" : "in fewer requests";
  return { sent: all, own: grouped.length < sent.length ? fewer : "one by one" };
}

async function keep(name: string): Promise<Kept> {
  const key = await keyOf(name);
  if (Object.hasOwn(ALONE, name)) return { key };
  const sent: Sent[] = [];
  const hand = BY_HAND[name];
  const answer = DEMOS[name]?.answer;
  const kit = await run(await codeOf(name), kitScope(clientOn(network(sent), credentials)), answer);
  const [only, more] = sent;
  const gives = hand || !only || more ? undefined : givesOf(kit.value, only.answer);
  let code = hand?.code;
  if (only && gives)
    code = fetchCode({ endpoint: only.path.replace(/\/count$/, ""), returns: gives }, readable(only.body));
  if (!code) return { key, ...(await itsOwn(name, sent)) };
  const own: Sent[] = [];
  const mine = await run(code, { fetch: network(own) }, answer);
  const pairs = hand?.same
    ? [hand.same({ ...kit.names, value: kit.value }, { ...mine.names, value: mine.value })]
    : [
        [kit.value, mine.value],
        // What both codes name the same holds the same.
        ...Object.keys(kit.names)
          .filter((n) => n in mine.names)
          .map((n) => [kit.names[n], mine.names[n]]),
      ];
  for (const [a, b] of pairs)
    if (!isDeepStrictEqual(a, b)) wrong.push([name, say("igdb-kit", a), say("by hand", b)].join("\n  "));
  return {
    key,
    ...(gives ? { gives } : {}),
    // Right for the day of the run only: not kept.
    sent: hand?.only ? [] : shown(name, own),
    ...(same(own, sent) && !hand?.same ? {} : { apart: true as const }),
  };
}
const say = (who: string, x: unknown) =>
  `${who} ${(JSON.stringify(x instanceof Map ? [...x] : x) ?? "undefined").slice(0, 400)}`;

const asked = process.argv.slice(2);
const all: Record<string, Kept> = { ...KEPT };
const keepAll = (names: string[]) =>
  Promise.all(
    names.map(async (name) => {
      all[name] = await keep(name).catch((e) => {
        throw new Error(name, { cause: e });
      });
    }),
  );
const names = asked.length ? asked : NAMES;
const codes = await Promise.all(names.map(codeOf));
const timed = names.filter((_, i) => codes[i]?.includes("AbortSignal.timeout"));
// One that gives up after a while goes before the queue the others make.
await keepAll(timed);
// Side by side, as the limiter spaces their requests.
await keepAll(names.filter((name) => !timed.includes(name)));

const alone = names.filter((name) => !all[name]?.sent);
console.log(
  `${names.length - alone.length} have their tabs. With igdb-kit alone: ${alone.join(", ") || "none"}`,
);
const lost = alone.filter((name) => KEPT[name]?.sent && !asked.includes(name));
if (lost.length) wrong.push(`${lost.join(", ")}: no tabs any more. Run it by its name if that is right.`);
// What IGDB answers on one day, no row or one more, takes no tab away.
const fetchless = names.filter((name) => all[name]?.own && KEPT[name]?.sent && !KEPT[name].own);
if (fetchless.length)
  wrong.push(
    `${fetchless.join(", ")}: igdb-kit's answer is not IGDB's any more, and the tab "fetch" would go. Write its code in lib/by-hand.ts, or take its lines out of data/by-hand.json first if that is right.`,
  );
if (wrong.length) {
  console.error(`\nNothing is written:\n${wrong.join("\n")}`);
  process.exit(1);
}
const inOrder = Object.fromEntries(NAMES.map((name) => [name, all[name]]));
await Bun.write(new URL("../data/by-hand.json", import.meta.url), `${JSON.stringify(inOrder, null, 2)}\n`);
console.log("data/by-hand.json is written");
