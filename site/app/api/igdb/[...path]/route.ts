// The docs relay: Try it's queries go through igdb-kit's own igdbProxy, with
// the docs key of site/.env, or with the visitor's key when they send one.
import { createIGDB, type IGDBClient } from "../../../../../packages/igdb-kit/src/index.ts";
import { igdbProxy } from "../../../../../packages/igdb-kit/src/proxy/index.ts";

type Handler = (request: Request) => Promise<Response>;
const env = (a: string, b: string) => process.env[a] ?? process.env[b] ?? "";

// One client per key, so each key keeps its own token and limiter. Visitor
// keys are kept for the last 50 keys at most, in this process only.
const handlers = new Map<string, Handler>();
function handlerFor(clientId: string, clientSecret: string): Handler {
  const key = `${clientId}:${clientSecret}`;
  let h = handlers.get(key);
  if (!h) {
    const igdb: IGDBClient = createIGDB({ clientId, clientSecret });
    h = igdbProxy({ igdb, maxLimit: 500, multiquery: false, cacheTtlMs: 5 * 60_000 });
    handlers.set(key, h);
    if (handlers.size > 50) handlers.delete(handlers.keys().next().value as string);
  }
  return h;
}

export async function POST(request: Request) {
  const own = request.headers.get("x-igdb-client-id");
  const ownSecret = request.headers.get("x-igdb-client-secret");
  const id = own && ownSecret ? own : env("CLIENT_ID", "TWITCH_CLIENT_ID");
  const secret = own && ownSecret ? ownSecret : env("CLIENT_SECRET", "TWITCH_CLIENT_SECRET");
  if (!id || !secret)
    return Response.json(
      [
        {
          title: "No key",
          status: 503,
          cause: "The docs relay has no Twitch key. Enter your own in the key menu, at the top.",
        },
      ],
      { status: 503 },
    );
  return handlerFor(id, secret)(request);
}
