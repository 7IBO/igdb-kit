// IGDB and Twitch for a program that is given no key: a server on this machine
// holds the key, answers whatever key the program has, and counts what reaches
// IGDB. to-relay.ts, loaded before the program, sends it all that it asks for.
import path from "node:path";

const { TWITCH_CLIENT_ID: clientId, TWITCH_CLIENT_SECRET: secret, ...rest } = process.env;
/** This machine's own settings, a proxy or a certificate, and not the key: what npm takes. */
export const settings = rest;
/** igdb-kit as npm installs it: from npm, or from the package of a version to come, KIT=igdb-kit-1.2.3.tgz. */
export const kitFrom = (npm: string) => (rest.KIT ? path.resolve(rest.KIT) : npm);
/** What Node.js loads before the program: `--import`, and the relay's address in `RELAY`. */
export const HOOK = path.join(import.meta.dir, "to-relay.ts");

export async function openRelay() {
  if (!clientId || !secret) throw new Error("Set TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET");
  const twitch = await fetch("https://id.twitch.tv/oauth2/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: secret,
      grant_type: "client_credentials",
    }),
  });
  if (!twitch.ok) throw new Error(`Twitch refuses the key: ${twitch.status}`);
  const { access_token } = (await twitch.json()) as { access_token: string };
  const ask = (at: string, body: string) =>
    fetch(`https://api.igdb.com/v4/${at}`, {
      method: "POST",
      headers: { "Client-ID": clientId, Authorization: `Bearer ${access_token}` },
      body,
    });

  let counted = 0;
  const relay = {
    /** Asks IGDB with the key, uncounted. */
    ask,
    origin: "",
    /** The status of each answer of IGDB to the program. */
    seen: [] as number[],
    /** How long IGDB took to give each of them, added up, in ms. */
    waited: 0,
    /** The keys that it asks with: the client ids of its requests, and the secrets it wants a token for. */
    ids: new Set<string>(),
    secrets: new Set<string>(),
    /** Set to answer as an IGDB that refuses all it is asked. */
    refuses: false,
    reset() {
      relay.seen = [];
      relay.waited = 0;
      relay.ids.clear();
      relay.secrets.clear();
      relay.refuses = false;
      counted = 0;
    },
  };
  const server = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    async fetch(req) {
      const { pathname, searchParams } = new URL(req.url);
      const body = await req.text();
      if (pathname === "/oauth2/token") {
        // Twitch reads them in the address as well as in the body.
        const given = searchParams.size ? searchParams : new URLSearchParams(body);
        relay.secrets.add(given.get("client_secret") ?? "");
        return Response.json({ access_token: "relay", expires_in: 5_000_000 });
      }
      // How many since the program last asked: it counts what each of its calls sends.
      if (pathname === "/seen") {
        const since = relay.seen.length - counted;
        counted = relay.seen.length;
        return Response.json(since);
      }
      const [, at] = /^\/v4\/(.+)$/.exec(pathname) ?? [];
      if (!at) return new Response("Not IGDB", { status: 404 });
      const asked = performance.now();
      // A connection that is cut, inside an answer too, is no answer of IGDB: the program is to run again.
      const res = relay.refuses
        ? Response.json([{ title: "Refused", status: 403 }], { status: 403 })
        : await ask(at, body)
            .then(async (answer) => new Response(await answer.text(), answer))
            .catch(({ message }) => new Response(message, { status: 502 }));
      const text = await res.text();
      relay.waited += performance.now() - asked;
      relay.seen.push(res.status);
      relay.ids.add(req.headers.get("client-id") ?? "");
      const kept = ["content-type", "x-count"].flatMap((name) => {
        const value = res.headers.get(name);
        return value ? [[name, value] as [string, string]] : [];
      });
      return new Response(text, { status: res.status, headers: kept });
    },
  });
  relay.origin = server.url.origin;
  return relay;
}
