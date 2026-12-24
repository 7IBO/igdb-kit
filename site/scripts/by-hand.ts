// What the tabs over an example show beside igdb-kit's code, in data/by-hand.json:
//
//   TWITCH_CLIENT_ID=… TWITCH_CLIENT_SECRET=… bun scripts/by-hand.ts [names]
//
// Each example, or those named, runs on IGDB as the page writes it, with
// igdb-kit then without it, and nothing is written unless the two hold the
// same answer, whole. An example that a few lines cannot answer keeps
// igdb-kit's code alone. lib/by-hand.test.ts says when one is to be run again.
import { isDeepStrictEqual } from "node:util";
import { LocalLimiter } from "../../packages/igdb-kit/src/index.ts";
import { BY_HAND } from "../lib/by-hand.ts";
import { fetchCode, readable } from "../lib/code.ts";
import { KEPT, type Kept } from "../lib/ways.ts";
import { clientOn, codeOf, keyOf, kitScope, NAMES, run } from "./hand-run.ts";

const API = "https://api.igdb.com/v4/";
const clientId = process.env.TWITCH_CLIENT_ID;
const clientSecret = process.env.TWITCH_CLIENT_SECRET;
if (!clientId || !clientSecret) throw new Error("Set TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET");
/** IGDB takes 4 requests a second, whoever sends them. */
const limiter = new LocalLimiter();

type Sent = { path: string; body: string; answer: unknown };
/** The requests as the tab shows them. One over several lines is shown as its code writes it. */
const said = (sent: Sent[]) =>
  sent.map(({ path, body }) => ({
    path,
    body:
      path === "multiquery" ? body.replace(/^ {4}/gm, "").trim() : readable(body.replace(/\s+/g, " ").trim()),
  }));
/** Two requests for what is next leave at two seconds, and ask for the same. */
const same = (a: Sent[], b: Sent[]) => {
  const text = (sent: Sent[]) => JSON.stringify(said(sent)).replace(/\b\d{10}\b/g, "now");
  return text(a) === text(b);
};
/** The network, writing down each request to IGDB with its answer. */
const network = (sent: Sent[]) =>
  (async (url: string, init?: RequestInit) => {
    if (!url.startsWith(API)) return fetch(url, init);
    const done = await limiter.acquire();
    const res = await fetch(url, init).finally(done);
    const body = String(init?.body ?? "");
    if (!res.ok) throw new Error(`${res.status} for ${body}\n${await res.text()}`);
    sent.push({ path: url.slice(API.length), body, answer: await res.clone().json() });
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
async function keep(name: string): Promise<Kept> {
  const key = await keyOf(name);
  const sent: Sent[] = [];
  const kit = await run(await codeOf(name), kitScope(clientOn(network(sent), credentials)));
  const hand = BY_HAND[name];
  const [only, more] = sent;
  const gives = hand || !only || more ? undefined : givesOf(kit.value, only.answer);
  let code = hand?.code;
  if (only && gives)
    code = fetchCode({ endpoint: only.path.replace(/\/count$/, ""), returns: gives }, readable(only.body));
  if (!code) return { key };
  const own: Sent[] = [];
  const mine = await run(code, { fetch: network(own) });
  const pairs = hand?.same
    ? [hand.same(kit.names, mine.names)]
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
    sent: hand?.only ? [] : said(own),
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
if (wrong.length) {
  console.error(`\nNothing is written:\n${wrong.join("\n")}`);
  process.exit(1);
}
const inOrder = Object.fromEntries(NAMES.map((name) => [name, all[name]]));
await Bun.write(new URL("../data/by-hand.json", import.meta.url), `${JSON.stringify(inOrder, null, 2)}\n`);
console.log("data/by-hand.json is written");
