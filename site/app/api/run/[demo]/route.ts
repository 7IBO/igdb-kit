// Runs one example of the guides with igdb-kit's client, and answers its
// result with the requests the library made: each one's path, time, size,
// and whether the client's cache answered it.
import {
  type CacheStore,
  createIGDB,
  type IGDBClient,
  LocalLimiter,
  memoryCache,
  memoryTokenStore,
  type RequestLog,
  type TokenStore,
} from "../../../../../packages/igdb-kit/src/index.ts";
import { DEMOS } from "../../../../lib/demos";

const env = (a: string, b: string) => process.env[a] ?? process.env[b] ?? "";

// Each run gets its own client, whose hook writes that run's requests; the
// token, the cache and the limiter are the key's, shared by its runs. Kept
// for the last 50 keys at most, in this process only.
type Shared = { tokens: TokenStore; cache: CacheStore; limiter: LocalLimiter };
const keys = new Map<string, Shared>();
function clientFor(clientId: string, clientSecret: string, log: RequestLog[]): IGDBClient {
  const key = `${clientId}:${clientSecret}`;
  let k = keys.get(key);
  if (!k) {
    k = { tokens: memoryTokenStore(), cache: memoryCache(), limiter: new LocalLimiter() };
    keys.set(key, k);
    if (keys.size > 50) keys.delete(keys.keys().next().value as string);
  }
  return createIGDB({
    clientId,
    clientSecret,
    tokenStore: k.tokens,
    cache: k.cache,
    limiter: k.limiter,
    cacheTtlMs: 5 * 60_000,
    hooks: { onRequest: (info) => log.push(info) },
  });
}

// At most 20 runs a visitor in 10 minutes on the docs key: an example can
// take several requests, and the key is shared.
const runs = new Map<string, number[]>();
function allowed(who: string) {
  const now = Date.now();
  const seen = (runs.get(who) ?? []).filter((t) => now - t < 10 * 60_000);
  if (seen.length >= 20) return false;
  seen.push(now);
  runs.delete(who);
  runs.set(who, seen);
  if (runs.size > 1000) runs.delete(runs.keys().next().value as string);
  return true;
}

const refuse = (status: number, title: string, cause: string) =>
  Response.json([{ title, status, cause }], { status });

export async function POST(request: Request, { params }: { params: Promise<{ demo: string }> }) {
  const { demo } = await params;
  const d = Object.hasOwn(DEMOS, demo) ? DEMOS[demo] : undefined;
  if (!d) return refuse(404, "Unknown example", "Only the examples of the guides run here.");
  const own = request.headers.get("x-igdb-client-id");
  const ownSecret = request.headers.get("x-igdb-client-secret");
  const mine = Boolean(own && ownSecret);
  const id = mine ? (own as string) : env("CLIENT_ID", "TWITCH_CLIENT_ID");
  const secret = mine ? (ownSecret as string) : env("CLIENT_SECRET", "TWITCH_CLIENT_SECRET");
  if (!id || !secret)
    return refuse(503, "No key", "The docs have no Twitch key. Enter your own in the key menu, at the top.");
  const who = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!mine && !allowed(who))
    return refuse(
      429,
      "Too many runs",
      "20 examples in 10 minutes on the docs key. Use your own key for more.",
    );
  const log: RequestLog[] = [];
  const t0 = performance.now();
  try {
    const data = await d.run(clientFor(id, secret, log));
    return Response.json({ data, calls: log, ms: Math.round(performance.now() - t0) });
  } catch (e) {
    return Response.json(
      { error: e instanceof Error ? `${e.name}: ${e.message}` : "The example failed.", calls: log },
      { status: 502 },
    );
  }
}
