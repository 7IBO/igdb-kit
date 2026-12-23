// The docs' igdb-kit clients, for Try it: the guides' examples and the
// reference pages' queries both run on them.
import {
  type CacheStore,
  createIGDB,
  type IGDBClient,
  LocalLimiter,
  memoryCache,
  memoryTokenStore,
  type RequestLog,
  type TokenStore,
} from "../../packages/igdb-kit/src/index.ts";
import { capturingFetch, type Exchange, ExchangeMemo, replayingCache } from "./exchanges";

const env = (a: string, b: string) => process.env[a] ?? process.env[b] ?? "";

// Each run gets its own client, whose hook writes that run's requests; the
// token, the cache and the limiter are the key's, shared by its runs. Kept
// for the last 50 keys at most, in this process only.
type Shared = { tokens: TokenStore; cache: CacheStore; limiter: LocalLimiter; memo: ExchangeMemo };
const keys = new Map<string, Shared>();
function clientFor(clientId: string, clientSecret: string, log: RequestLog[], sent: Exchange[]): IGDBClient {
  const key = `${clientId}:${clientSecret}`;
  let k = keys.get(key);
  if (!k) {
    k = {
      tokens: memoryTokenStore(),
      cache: memoryCache(),
      limiter: new LocalLimiter(),
      memo: new ExchangeMemo(),
    };
    keys.set(key, k);
    if (keys.size > 50) keys.delete(keys.keys().next().value as string);
  }
  return createIGDB({
    clientId,
    clientSecret,
    tokenStore: k.tokens,
    cache: replayingCache(k.cache, k.memo, sent),
    fetch: capturingFetch(k.memo, sent),
    limiter: k.limiter,
    cacheTtlMs: 5 * 60_000,
    hooks: { onRequest: (info) => log.push(info) },
  });
}

// At most 40 runs a visitor in 10 minutes on the docs key: an example can
// take several requests, and the key is shared.
const runs = new Map<string, number[]>();
function allowed(who: string) {
  const now = Date.now();
  const seen = (runs.get(who) ?? []).filter((t) => now - t < 10 * 60_000);
  if (seen.length >= 40) return false;
  seen.push(now);
  runs.delete(who);
  runs.set(who, seen);
  if (runs.size > 1000) runs.delete(runs.keys().next().value as string);
  return true;
}

export const refuse = (status: number, title: string, cause: string) =>
  Response.json([{ title, status, cause }], { status });

/**
 * The client of a run, on the visitor's key or the docs key, or the answer
 * that refuses it (no key, too many runs on the docs key).
 */
export function runClient(request: Request, log: RequestLog[], sent: Exchange[] = []): IGDBClient | Response {
  const own = request.headers.get("x-igdb-client-id");
  const ownSecret = request.headers.get("x-igdb-client-secret");
  const mine = Boolean(own && ownSecret);
  const id = mine ? (own as string) : env("CLIENT_ID", "TWITCH_CLIENT_ID");
  const secret = mine ? (ownSecret as string) : env("CLIENT_SECRET", "TWITCH_CLIENT_SECRET");
  if (!id || !secret)
    return refuse(503, "No key", "The docs have no Twitch key. Enter your own in the key menu, at the top.");
  const who = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!mine && !allowed(who))
    return refuse(429, "Too many runs", "40 runs in 10 minutes on the docs key. Use your own key for more.");
  return clientFor(id, secret, log, sent);
}

/**
 * An error as igdb-kit throws it: its class, its message, and its status when
 * IGDB sent one. A QueryError or a NotFoundError is the query's fault (400),
 * and an answer of its own; any other, IGDB's or the network's (502).
 * `before` says igdb-kit sent nothing. The requests sent are kept, for the
 * raw view.
 */
export function kitError(e: unknown, log: RequestLog[], sent: Exchange[] = [], before = log.length === 0) {
  const err = e as { name?: string; message?: string; status?: number; suggestions?: unknown };
  const query = err?.name === "QueryError" || err?.name === "NotFoundError" || err?.name === "TierError";
  return Response.json(
    {
      error: {
        name: err?.name ?? "Error",
        message: err?.message ?? "The query failed.",
        status: err?.status,
        before,
        query,
        suggestions: Array.isArray(err?.suggestions) ? err.suggestions : undefined,
      },
      calls: log,
      sent,
    },
    { status: query ? 400 : 502 },
  );
}
