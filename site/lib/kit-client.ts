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
import { capturingFetch, type Exchange, ExchangeMemo, replayingCache, trim } from "./exchanges";

const env = (a: string, b: string) => process.env[a] ?? process.env[b] ?? "";

// Each run gets its own client, whose hook writes that run's requests; the
// token, the cache and the limiter are the key's, shared by its runs. Kept
// for the last 50 keys at most, in this process only.
type Shared = { tokens: TokenStore; cache: CacheStore; limiter: LocalLimiter; memo: ExchangeMemo };
const keys = new Map<string, Shared>();
function clientFor(
  clientId: string,
  clientSecret: string,
  own: boolean,
  log: RequestLog[],
  sent: Exchange[],
  signal: AbortSignal,
): IGDBClient {
  const key = `${clientId}:${clientSecret}`;
  let k = keys.get(key);
  if (!k) {
    k = {
      tokens: memoryTokenStore(),
      // 50 visitors' caches at the library's 50 MB each would fill the
      // server; the docs key, which most runs share, keeps that size.
      cache: memoryCache(own ? { maxBytes: 4_000_000 } : {}),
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
    fetch: capturingFetch(k.memo, sent, signal),
    limiter: k.limiter,
    cacheTtlMs: 5 * 60_000,
    retryTimeoutMs: 3000,
    hooks: { onRequest: (info) => log.push(info) },
  });
}

// At most 40 runs a visitor in 10 minutes on the docs key: an example can
// take several requests, and the key is shared. The names of an answer's ids
// and the ones proposed while typing have their own count, one small request
// each: they never use up the runs.
const MOST = { runs: 40, names: 120 };
type Use = keyof typeof MOST;
const seenBy: Record<Use, Map<string, number[]>> = { runs: new Map(), names: new Map() };
function allowed(who: string, use: Use) {
  const all = seenBy[use];
  const now = Date.now();
  const seen = (all.get(who) ?? []).filter((t) => now - t < 10 * 60_000);
  if (seen.length >= MOST[use]) return false;
  seen.push(now);
  all.delete(who);
  all.set(who, seen);
  if (all.size > 1000) all.delete(all.keys().next().value as string);
  return true;
}

/**
 * How long a run may ask IGDB. IGDB gives up on its heaviest queries after
 * 29 s, and the library then tries them again: the server stayed busy long
 * after its visitor had left.
 */
const RUN_MS = 10_000;

/** The run's answer, or the reason it is too long to wait for. */
export async function inTime(run: () => Promise<Response>): Promise<Response> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<Response>((done) => {
    timer = setTimeout(
      () =>
        done(refuse(504, "Too long", "No answer in 10 seconds: IGDB is slow, or many queries are waiting.")),
      RUN_MS,
    );
  });
  try {
    return await Promise.race([run(), late]);
  } finally {
    clearTimeout(timer);
  }
}

export const refuse = (status: number, title: string, cause: string) =>
  Response.json([{ title, status, cause }], { status });

/**
 * The client of a run, on the visitor's key or the docs key, or the answer
 * that refuses it (no key, too many runs on the docs key).
 */
export function runClient(
  request: Request,
  log: RequestLog[],
  sent: Exchange[] = [],
  use: Use = "runs",
): IGDBClient | Response {
  const own = request.headers.get("x-igdb-client-id");
  const ownSecret = request.headers.get("x-igdb-client-secret");
  const mine = Boolean(own && ownSecret);
  const id = mine ? (own as string) : env("CLIENT_ID", "TWITCH_CLIENT_ID");
  const secret = mine ? (ownSecret as string) : env("CLIENT_SECRET", "TWITCH_CLIENT_SECRET");
  if (!id || !secret) return refuse(503, "No key", "The docs have no Twitch key. Enter yours at the top.");
  const who = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!mine && !allowed(who, use))
    return refuse(
      429,
      "Too many runs",
      "40 runs in 10 minutes, the most on the docs key. Use your own for more.",
    );
  return clientFor(id, secret, mine, log, sent, AbortSignal.timeout(RUN_MS));
}

/**
 * An error as igdb-kit throws it: its class, its message, and its status when
 * IGDB sent one. A QueryError or a NotFoundError is the query's fault, and the
 * run's answer: 200, or the browser's console calls it a failed request, as
 * if the docs were broken. Any other is IGDB's or the network's (502).
 * `before` says igdb-kit sent nothing. The requests sent are kept, for the
 * raw view.
 */
function kitError(e: unknown, log: RequestLog[], sent: Exchange[] = [], before = log.length === 0) {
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
    { status: query ? 200 : 502 },
  );
}

/**
 * One Try it: what the run returns, with the requests igdb-kit made for it
 * and what IGDB answered, or its error. `refused` is called when igdb-kit
 * threw before it sent anything.
 */
export function answer(
  request: Request,
  run: (igdb: IGDBClient) => Promise<unknown>,
  refused?: (igdb: IGDBClient) => Promise<void>,
): Response | Promise<Response> {
  const log: RequestLog[] = [];
  const sent: Exchange[] = [];
  const igdb = runClient(request, log, sent);
  if (igdb instanceof Response) return igdb;
  const t0 = performance.now();
  return inTime(async () => {
    try {
      const data = (await run(igdb)) ?? null;
      return Response.json({
        data,
        sent: trim(sent, data),
        calls: log,
        ms: Math.round(performance.now() - t0),
      });
    } catch (e) {
      const before = refused ? sent.length === 0 : undefined;
      if (before) await refused?.(igdb);
      return kitError(e, log, trim(sent, null), before);
    }
  });
}
