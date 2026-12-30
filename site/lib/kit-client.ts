// The docs' igdb-kit clients, for Try it: the guides' examples and the
// reference pages' queries both run on them.
import { createHash } from "node:crypto";
import {
  AuthError,
  type CacheStore,
  createIGDB,
  type IGDBClient,
  LocalLimiter,
  memoryCache,
  memoryTokenStore,
  QueueFullError,
  type RequestLog,
  type TokenStore,
} from "../../packages/igdb-kit/src/index.ts";
import { report } from "./console-errors";
import { capturingFetch, type Exchange, ExchangeMemo, replayingCache, trim } from "./exchanges";
import { fromElsewhere, MOST, visitorOf, waitOf } from "./visitors";

const env = (a: string, b: string) => process.env[a] ?? process.env[b] ?? "";
/** The docs' own Twitch key, which every visitor without one shares. */
const docsKey = () => ({
  id: env("CLIENT_ID", "TWITCH_CLIENT_ID"),
  secret: env("CLIENT_SECRET", "TWITCH_CLIENT_SECRET"),
});

/** The visitor's own key, when the page sends one whole. */
export function ownKey(request: Request) {
  const id = request.headers.get("x-igdb-client-id");
  const secret = request.headers.get("x-igdb-client-secret");
  return id && secret ? { id, secret } : undefined;
}

// Each run gets its own client, whose hook writes that run's requests; the
// token, the limiter and the cache are the key's, shared by its runs, in this
// process only. The run of an example has a cache of its own.
type Shared = { tokens: TokenStore; cache: CacheStore; limiter: LocalLimiter; memo: ExchangeMemo };
const make = (own: boolean): Shared => ({
  tokens: memoryTokenStore(),
  // 50 visitors' caches at the library's 50 MB each would fill the
  // server; the docs key, which most runs share, keeps that size.
  cache: memoryCache(own ? { maxBytes: 4_000_000 } : {}),
  // Eight seconds of requests may wait: a run behind more than that would end before its turn.
  limiter: new LocalLimiter({ maxQueueSize: 32 }),
  memo: new ExchangeMemo(),
});

/** How long an answer serves whoever asks the same on the same key. */
const SHARED_MS = 5 * 60_000;
/** The docs key has a place of its own: no key typed in the page can push it out. */
const docs = make(false);
/** The last 50 keys of visitors. */
const keys = new Map<string, Shared>();
function sharedBy(clientId: string, clientSecret: string) {
  const key = createHash("sha256").update(`${clientId}:${clientSecret}`).digest("base64url");
  const shared = keys.get(key) ?? make(true);
  keys.delete(key);
  keys.set(key, shared);
  if (keys.size > 50) keys.delete(keys.keys().next().value as string);
  return shared;
}

/** What a run writes down as it goes, when it gives up, and whether it starts from an empty cache. */
type Run = { log?: RequestLog[]; sent?: Exchange[]; signal?: AbortSignal; fresh?: boolean };

function clientFor(
  key: { id: string; secret: string; own: boolean },
  { log = [], sent = [], signal = AbortSignal.timeout(RUN_MS), fresh = false }: Run = {},
): IGDBClient {
  const k = key.own ? sharedBy(key.id, key.secret) : docs;
  return createIGDB({
    clientId: key.id,
    clientSecret: key.secret,
    tokenStore: k.tokens,
    cache: replayingCache(fresh ? memoryCache() : k.cache, k.memo, sent),
    fetch: capturingFetch(k.memo, sent, signal),
    limiter: {
      // A run past its time leaves the queue, instead of taking its turn for an answer nobody reads.
      acquire: (o) =>
        k.limiter.acquire({ ...o, signal: o?.signal ? AbortSignal.any([o.signal, signal]) : signal }),
      reportRateLimited: () => k.limiter.reportRateLimited(),
    },
    // An example keeps what its own code says to keep.
    ...(fresh ? {} : { cacheTtlMs: SHARED_MS }),
    retryTimeoutMs: 3000,
    hooks: { onRequest: (info) => log.push(info) },
  });
}

/**
 * How long a run may ask IGDB. IGDB gives up on its heaviest queries after
 * 29 s, and the library then tries them again: the server would stay busy
 * long after its visitor left.
 */
const RUN_MS = 10_000;

/** What `run` gives, or what `late` says once `ms` have passed. */
async function within<T>(ms: number, run: () => Promise<T>, late: () => T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const over = new Promise<T>((done) => {
    timer = setTimeout(() => done(late()), ms);
  });
  try {
    return await Promise.race([run(), over]);
  } finally {
    clearTimeout(timer);
  }
}

/** The run's answer, or the reason it is too long to wait for. */
export const inTime = (run: () => Promise<Response>) =>
  within(RUN_MS, run, () =>
    refuse(504, "Too long", "No answer in 10 seconds: IGDB is slow, or many queries are waiting."),
  );

export const refuse = (status: number, title: string, cause: string, headers?: HeadersInit) =>
  Response.json([{ title, status, cause }], { status, headers });

/** What a visitor reads of their key, when igdb-kit or Twitch does not take it. */
export const KEY_REFUSED = "This key is refused: check the Client ID and the client secret.";

/**
 * The client of a run, on the visitor's key or the docs key, or the answer
 * that refuses it (another website, no key, a key badly pasted, too many runs).
 */
export function runClient(
  request: Request,
  run: Run = {},
  use: "runs" | "names" = "runs",
): IGDBClient | Response {
  if (fromElsewhere(request))
    return refuse(403, "Another website", "Queries run here from the pages of these docs only.");
  const mine = ownKey(request);
  const { id, secret } = mine ?? docsKey();
  if (!id || !secret) return refuse(503, "No key", "The docs have no Twitch key. Enter yours at the top.");
  const count = mine ? "own" : use;
  const wait = waitOf(visitorOf(request), count);
  if (wait) {
    const minutes = Math.ceil(wait / 60);
    const again = `The next one in ${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
    return refuse(
      429,
      `Too many ${use}`,
      `${MOST[count]} ${use} in 10 minutes, the most ${mine ? "for one visitor" : "on the docs key"}. ${again}${mine ? "" : ", or now with your own key"}.`,
      { "retry-after": String(wait) },
    );
  }
  try {
    return clientFor({ id, secret, own: Boolean(mine) }, run);
  } catch (e) {
    // A character that no key has, such as a tab. In the docs key, their author has to be told.
    if (mine && e instanceof AuthError) return refuse(401, "Key refused", KEY_REFUSED);
    throw e;
  }
}

/** How long an answer on the docs key holds: asking again and again cannot spend it. */
export const CHECKED_MS = 5 * 60_000;
/** A refusal is asked again sooner: one odd answer of Twitch is no lost key. */
export const REFUSED_MS = 30_000;
/** The longest a probe waits for it: a request that hangs is tried again, for up to 20 s in all. */
export const PROBE_MS = 5000;
let checked: { until: number; takes: Promise<boolean> } | undefined;

/**
 * Whether Twitch takes the docs key. Without it every page still opens and
 * Try it answers only who enters their own, so a probe has to ask. IGDB or
 * Twitch slow or down is not the key's fault, and says nothing of it.
 */
export function docsKeyTaken(now = Date.now(), wait = PROBE_MS) {
  if (!checked || now >= checked.until) {
    const asked = { until: now + CHECKED_MS, takes: askTwitch() };
    asked.takes.then((ok) => {
      if (!ok) asked.until = now + REFUSED_MS;
    });
    checked = asked;
  }
  const { takes } = checked;
  return within(
    wait,
    () => takes,
    () => true,
  );
}
async function askTwitch() {
  const { id, secret } = docsKey();
  if (!id || !secret) return false;
  try {
    // The smallest request IGDB answers, which no cache holds.
    await clientFor({ id, secret, own: false }).raw("platforms/count", "");
    return true;
  } catch (e) {
    return (e as { name?: string }).name !== "AuthError";
  }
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
  const err = e as { name?: string; message?: string; status?: number };
  const query = err?.name === "QueryError" || err?.name === "NotFoundError" || err?.name === "TierError";
  return Response.json(
    {
      error: {
        name: err?.name ?? "Error",
        message: err?.message ?? "The query failed.",
        status: err?.status,
        before,
        query,
      },
      calls: log,
      sent,
    },
    { status: query ? 200 : 502 },
  );
}

/** What the examples gave on the docs key, by their name. */
const given = new Map<string, { until: number; answer: Promise<{ status: number; body: object }> }>();

/** The answer of an example, asked once for the visitors of the next minutes: it says what it cost then. */
async function once(example: string, ask: () => Promise<Response>) {
  let last = given.get(example);
  if (!last || last.until < Date.now()) {
    const asked = {
      until: Date.now() + SHARED_MS,
      answer: ask().then(async (res) => ({ status: res.status, body: await res.json() })),
    };
    const forget = () => given.get(example) === asked && given.delete(example);
    asked.answer.then(({ status, body }) => (status !== 200 || "error" in body) && forget(), forget);
    given.set(example, asked);
    last = asked;
  }
  const { status, body } = await last.answer;
  return Response.json(body, { status });
}

/**
 * One Try it: what the run returns, with the requests igdb-kit made for it
 * and what IGDB answered, or its error. `route` and `path` say where an error
 * comes from (console-errors), and `ours` that the docs wrote the query. The
 * run of an `example` starts from an empty cache, so that its requests are
 * those its code costs. `inOrder` sets the requests as the page shows them.
 * `refused` is called when igdb-kit threw before it sent anything.
 */
export async function answer(
  request: Request,
  run: (igdb: IGDBClient) => Promise<unknown>,
  {
    route,
    path,
    ours = false,
    example,
    inOrder = (sent) => sent,
    refused,
  }: {
    route: string;
    path?: string;
    ours?: boolean;
    example?: string;
    inOrder?: (sent: Exchange[]) => Exchange[];
    refused?: (igdb: IGDBClient) => Promise<void>;
  },
): Promise<Response> {
  const log: RequestLog[] = [];
  const sent: Exchange[] = [];
  const igdb = runClient(request, { log, sent, fresh: Boolean(example) });
  if (igdb instanceof Response) return igdb;
  const onDocsKey = !ownKey(request);
  const ask = () => {
    const t0 = performance.now();
    return inTime(async () => {
      try {
        const data = (await run(igdb)) ?? null;
        return Response.json({
          data,
          sent: trim(inOrder(sent), data),
          calls: log,
          ms: Math.round(performance.now() - t0),
        });
      } catch (e) {
        if (e instanceof QueueFullError)
          return refuse(503, "Busy", "Many queries are waiting for their turn. Try again in a moment.");
        await report(e, { route, path, method: request.method }, { ours, ownKey: !onDocsKey });
        const before = refused ? sent.length === 0 : undefined;
        if (before) await refused?.(igdb);
        return kitError(e, log, trim(inOrder(sent), null), before);
      }
    });
  };
  return example && onDocsKey ? once(example, ask) : ask();
}
