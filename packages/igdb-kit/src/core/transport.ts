import type { ExecuteOptions, RawResponse } from "../query/query";
import type { TokenProvider } from "./auth";
import {
  AuthError,
  errorFromResponse,
  IGDBError,
  type IGDBErrorOptions,
  NetworkError,
  RateLimitError,
} from "./errors";
import { Fault, type FaultOptions } from "./fault";
import { byFirewall, Firewall, givesNoReason } from "./firewall";
import type { Limiter } from "./limiter";
import { backoffDelay, PROXY_GAVE_UP, PROXY_TIMED_OUT, quoted, sleep } from "./util";

/** One request, as `hooks.onRequest` reports it. */
export interface RequestLog {
  /** The path requested: `games`, `games/count`, `multiquery`, `webhooks`... */
  path: string;
  method: "GET" | "POST" | "DELETE";
  /** The HTTP status, or 0 when no answer came (network error, timeout, abort). */
  status: number;
  /** From sending the request to reading the whole response, in milliseconds; 0 from the cache. */
  durationMs: number;
  /** Size of the response body. */
  bytes: number;
  /** 1 for the first try, then 2, 3... for retries. */
  attempt: number;
  /** Queries in a multiquery, 1 otherwise. */
  blocks: number;
  /** True when the response came from the client's cache, with no request to IGDB. */
  cached: boolean;
}

export interface TransportHooks {
  /**
   * A request ended, with a response or an error, or a response came from the cache: for logs and
   * metrics. Called once per try, `attempt` counting them from 1. `status` is 0 when no answer came,
   * and `blocks` is the number of queries in a multiquery. When IGDB fails twice (500) on a multiquery
   * or on a filter written as a text, or takes too long for a page of igdb-kit's own, the next try
   * asks for one row of its endpoint, to tell a fault of the query from an IGDB that is down. After a
   * 403 without a reason too, to tell it from a refused key; then no more for ten seconds, if the key
   * works. An error thrown here is ignored.
   */
  onRequest?: (info: RequestLog) => void;
  /**
   * A request is about to be retried after a 429, a 5xx or a network error. Also called with the
   * path `oauth2/token` when renewing the token ahead of its expiry failed, in the last 5% of its
   * life (about 3 days): the token still works, and the renewal is tried again after 1 minute, then
   * 2, 4 and so on up to 30.
   */
  onRetry?: (info: { path: string; attempt: number; delayMs: number; reason: unknown }) => void;
  /** IGDB answered 429. */
  onRateLimited?: (info: { path: string }) => void;
  /**
   * The credentials were refused, which no retry fixes: the one to alert on. Twitch refused the
   * client id or secret, or IGDB answered 401 or 403 (a token refused after its renewal, a fixed
   * `accessToken`, a proxy's own credentials). A text that IGDB's firewall refuses does not call it.
   * `expiresAt` says when requests start to fail, as long as the token in use still works, and is
   * `null` when they fail now. Called once per token request Twitch refuses, in each process, and at
   * most once per request IGDB refuses, until the credentials are fixed: group the alerts. Through a
   * proxy, alert from the server, since each visitor's browser hears it too. What it throws or
   * rejects is ignored.
   */
  onAuthError?: (info: AuthErrorInfo) => unknown;
}

export interface AuthErrorInfo {
  /** `oauth2/token` for Twitch, else the IGDB path of the refused request. */
  path: string;
  /** The error the waiting requests fail with, or would fail with once the token expires. */
  error: AuthError;
  /**
   * When requests start to fail: the expiry of the token in use, when only its renewal ahead of
   * expiry was refused. `null` when requests fail now.
   */
  expiresAt: number | null;
}

/** @internal Calls `onAuthError`, ignoring what it throws or rejects. */
export function reportAuthError(hook: TransportHooks["onAuthError"], info: AuthErrorInfo): void {
  if (!hook) return;
  try {
    void Promise.resolve(hook(info)).catch(() => {});
  } catch {
    // ignored
  }
}

/** @internal Calls `hooks.onRequest`, ignoring what it throws: a log must not fail a request. */
export function reportRequest(hooks: TransportHooks | undefined, info: RequestLog): void {
  try {
    hooks?.onRequest?.(info);
  } catch {
    // ignored
  }
}

/** @internal Queries in a request body: one per line of a multiquery. */
export function blocksOf(path: string, body: string | undefined): number {
  return path === "multiquery" && body
    ? body.split("\n").filter((line) => line.startsWith("query ")).length
    : 1;
}

/**
 * @internal What sends a request. Not `typeof fetch`: Bun's also has `preconnect()`, which a plain
 * wrapper lacks. Written as a method, which takes a wrapper of the address alone as well as one
 * typed like `fetch` itself.
 */
export type Fetch = {
  fetch(input: string | URL | Request, init?: RequestInit): Promise<Response>;
}["fetch"];

export interface TransportOptions {
  /** Absent when requests go through your own proxy, which adds the credentials. */
  clientId?: string | undefined;
  tokens?: TokenProvider | undefined;
  limiter: Limiter;
  fetch?: Fetch | undefined;
  baseUrl?: string | undefined;
  /**
   * How long a request is retried, counted from its first failure. Time waiting for a request slot
   * does not count, nor for a token that comes. A query written as a text can be refused sooner: see
   * {@link Fault}.
   * @defaultValue `30_000`
   */
  retryTimeoutMs?: number | undefined;
  /**
   * Timeout of a single HTTP attempt, reading the response included: IGDB gives up after 29 s, and
   * the rest leaves time to download a large response.
   * @defaultValue `45_000`
   */
  attemptTimeoutMs?: number | undefined;
  hooks?: TransportHooks | undefined;
}

/** @internal */
export interface SendOptions extends ExecuteOptions, FaultOptions {
  /** It is one row, asked to tell whose fault a failure is, for a request that has failed since then. */
  row?: { since: number } | undefined;
}

/** @internal What IGDB answers at once whenever it is up. */
export const ONE_ROW = "limit 1;";

/** @internal The same of its search, asked for a query that searches: it can be down alone. */
export const ONE_FOUND = 'search "mario"; limit 1;';

/** @internal The default of `attemptTimeoutMs`. */
export const ATTEMPT_TIMEOUT_MS = 45_000;

/**
 * How long one row is waited for after a 403, or once the retry budget is spent. After a 403, each try that
 * gets no answer doubles it, since IGDB may only be slow, up to this long past the budget.
 */
const ONE_ROW_MS = 5_000;

const RETRYABLE = new Set([429, 500, 502, 503, 504]);

/**
 * Sends one POST to IGDB through the limiter, with auth renewal on 401 and retries on 429, 5xx and
 * network errors until the retry budget, which starts at the first failure, runs out. Every IGDB
 * request is a read, so retries are safe. A failure that is the request's own ends it sooner: see
 * {@link Fault}.
 */
export class Transport {
  private readonly fetchFn: Fetch;
  private readonly baseUrl: string;
  readonly firewall = new Firewall();

  constructor(private readonly options: TransportOptions) {
    this.fetchFn = options.fetch ?? globalThis.fetch;
    this.baseUrl = (options.baseUrl ?? "https://api.igdb.com/v4").replace(/\/$/, "");
  }

  /**
   * Waits for ever where Next.js would never answer. With Cache Components, it prepares pages ahead
   * of their visits, and a `fetch` made there outside `"use cache"` is not sent: it rejects once the
   * page is ready. A query started there must share nothing: a visitor's identical query waited with
   * it, then failed after 30 s, and a cached function in its batch kept the page from being ready.
   *
   * Next.js's own `fetch` says where that is: with a signal already aborted, it sends nothing
   * elsewhere and rejects at once.
   */
  async answered(): Promise<void> {
    // Read at each call: Next.js patches the global fetch after it has loaded the client's module.
    const next: NextFetch = globalThis.fetch;
    const own: NextFetch = this.options.fetch ?? next;
    const patched = [next, own].find((fetchFn) => fetchFn?.__nextPatched);
    if (!patched || answersEverywhere(patched)) return;
    const refusal = await refusalOf(own);
    if (!refusal) return;
    // `next dev` drops the render it checks a page with, for the page's own fault as well: Next.js's
    // `fetch` then rejects each call with one same error, which a wrapper's own failure is not.
    if (refusal.digest === "HANGING_PROMISE_REJECTION" || (await refusalOf(patched)) === refusal)
      throw refusal;
  }

  private addressRefused(): string {
    const { tokens, baseUrl = "" } = this.options;
    if (tokens || SCHEME.test(baseUrl))
      return `${tokens ? "baseUrl" : "proxyUrl"} is ${quoted(baseUrl)}: a whole address starts with https:// or http://, then names its host`;
    return (
      `proxyUrl is ${quoted(baseUrl)}, which only a page can complete. On a server, give the whole ` +
      "address, or use a client made with clientId and clientSecret"
    );
  }

  /** Sends an Apicalypse query. */
  send(path: string, body: string, options: SendOptions = {}): Promise<RawResponse> {
    return this.request("POST", path, { body, contentType: "text/plain" }, options);
  }

  /** Sends any IGDB request (the webhooks API uses GET, DELETE and form bodies). */
  async request(
    method: "GET" | "POST" | "DELETE",
    path: string,
    { body, contentType }: { body?: string | undefined; contentType?: string | undefined },
    options: SendOptions = {},
  ): Promise<RawResponse> {
    const { signal, priority, page, row } = options;
    // Called on its own: a browser and Cloudflare Workers refuse a `fetch` called as another object's method.
    const { fetchFn } = this;
    const budget = this.options.retryTimeoutMs ?? 30_000;
    const timeoutMs = this.options.attemptTimeoutMs ?? ATTEMPT_TIMEOUT_MS;
    const endpoint =
      page?.endpoint ?? (contentType === "text/plain" && !row ? endpointOf(path, body) : undefined);
    const oneRow = /\bsearch\s+"/.test(body ?? "") ? ONE_FOUND : ONE_ROW;
    const fault = new Fault(path, budget, endpoint ? options : { proven: true });
    // Set at the first failure, and pushed back by the time retries wait for a token and a slot.
    let since = row?.since;
    const spent = () => {
      since ??= Date.now();
      return Date.now() - since;
    };
    let renewedToken = false;
    let pauses = 0;
    let rowMs = ONE_ROW_MS;

    /**
     * Waits before trying again after this failure, of IGDB or of Twitch. `false` when it is time to
     * give up: after a proxy that has given up itself (`over`), or once the budget is spent.
     */
    const retry = async (
      attempt: number,
      failure: IGDBError,
      how: { reason?: unknown; twitch?: boolean; over?: boolean } = {},
    ): Promise<boolean> => {
      // Neither Twitch nor a limit reached says anything of the query.
      const judged = !how.twitch && !(failure instanceof RateLimitError);
      const tooLong = judged && fault.failed(failure, spent());
      if (how.over && !tooLong) return false;
      // One row is asked for soon, however many tries came before.
      if (tooLong) pauses = 0;
      pauses++;
      // The requests that wait for a token share the pause between its tries.
      const shared = how.twitch ? this.options.tokens?.pauseMs : undefined;
      const delayMs = shared || backoffDelay(pauses, 300, 10_000) + 100;
      if (!tooLong && spent() + delayMs >= budget) return false;
      this.options.hooks?.onRetry?.({
        path,
        attempt: attempt + 1,
        delayMs,
        reason: how.reason ?? failure,
      });
      await sleep(delayMs, signal);
      return true;
    };

    for (let attempt = 0; ; attempt++) {
      signal?.throwIfAborted();
      const sent = fault.doubt && endpoint ? { path: endpoint, body: oneRow } : { path, body };
      const queued = Date.now();
      let started = queued;
      let release = () => {};
      const report = (status: number, bytes: number) =>
        reportRequest(this.options.hooks, {
          path: sent.path,
          method,
          status,
          durationMs: Date.now() - started,
          bytes,
          attempt: attempt + 1,
          blocks: blocksOf(sent.path, sent.body),
          cached: false,
        });
      let status: number;
      let text: string;
      let bytes: number;
      let headers: Headers;
      let token: string | undefined;
      let timeout: AbortSignal | undefined;
      let waitMs = timeoutMs;
      try {
        // Before taking a request slot, which a slow token request would hold.
        token = await this.options.tokens?.getToken(signal).catch((error: unknown) => {
          throw forRequest(error, path, body);
        });
        release = await this.options.limiter.acquire({
          signal,
          priority: this.firewall.apart(sent.body) ? "background" : priority,
        });
        started = Date.now();
        if (since !== undefined) since += started - queued;
        if (row || (fault.doubt && spent() >= budget))
          waitMs = Math.min(Math.max(ONE_ROW_MS, Math.min(rowMs, budget + ONE_ROW_MS - spent())), timeoutMs);
        timeout = AbortSignal.timeout(waitMs);
        const res = await fetchFn(`${this.baseUrl}/${sent.path}`, {
          method,
          headers: {
            ...(this.options.clientId ? { "Client-ID": this.options.clientId } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            Accept: "application/json",
            ...(contentType ? { "Content-Type": contentType } : {}),
          },
          ...(sent.body === undefined ? {} : { body: sent.body }),
          signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        });
        status = res.status;
        headers = res.headers;
        // Bytes, not characters: IGDB caps responses at 10 MB, and page sizes are learned from these.
        const buffer = await res.arrayBuffer();
        bytes = buffer.byteLength;
        text = new TextDecoder().decode(buffer);
      } catch (error) {
        release();
        if (timeout) report(0, 0);
        if (signal?.aborted) throw signal.reason;
        if (error instanceof IGDBError) {
          // From the token provider or the limiter: a Twitch that fails or cannot be reached is
          // retried like IGDB, refused credentials and a full queue are not.
          if (!(error instanceof NetworkError)) throw error;
          if (!(await retry(attempt, error, { twitch: true }))) throw error;
          continue;
        }
        const timedOut = timeout?.aborted === true;
        if (timedOut) rowMs *= 2;
        if (!timedOut && !this.options.fetch && !isAddress(this.baseUrl))
          throw new IGDBError(this.addressRefused(), { endpoint: path, query: body, cause: error });
        const failure = new NetworkError(
          timedOut
            ? `Request to ${path} timed out after ${waitMs} ms`
            : `Request to ${path} failed: ${errorMessage(error)}`,
          { cause: error, endpoint: path, query: body, timedOut },
        );
        // A proxy has asked IGDB again meanwhile: a second request would only wait as long.
        const over = timedOut && !this.options.tokens;
        if (!(await retry(attempt, failure, { reason: error, over }))) throw failure;
        continue;
      }
      release();
      report(status, bytes);

      if (status >= 200 && status < 300) {
        const data = parseBody(text, headers, { status, endpoint: path, query: body });
        if (!fault.doubt) {
          const count = headers.get("x-count");
          return { data, total: count === null ? undefined : Number(count), bytes };
        }
        if (Array.isArray(data)) {
          fault.answered();
          continue;
        }
      }

      // A token of the caller's own is not renewed.
      const own = status === 401 && token && this.options.tokens?.canRefresh === false;
      const error = own
        ? new AuthError(
            `IGDB refused the accessToken on ${path}: it has expired, or belongs to another clientId. ` +
              "Give the clientSecret instead, and igdb-kit renews the token itself",
            { status, endpoint: path, query: body },
          )
        : errorFromResponse(status, text, { endpoint: path, query: body });
      if (status === 401 && !renewedToken && token && this.options.tokens?.canRefresh) {
        renewedToken = true;
        try {
          await this.options.tokens.invalidate(token, signal);
        } catch (renewal) {
          if (signal?.aborted) throw signal.reason;
          // Retried as the first token is: the refused one is gone from the store, so the next try
          // asks Twitch again.
          const failure = forRequest(renewal, path, body);
          if (!(failure instanceof NetworkError)) throw failure;
          if (!(await retry(attempt, failure, { twitch: true }))) throw failure;
        }
        continue;
      }
      if (status === 429) {
        this.options.limiter.reportRateLimited();
        this.options.hooks?.onRateLimited?.({ path: sent.path });
      }
      // A proxy's 503 for its own refused credentials is one too: retrying will not help.
      const refused = error instanceof AuthError;
      // Of the key or of a text: one row tells, asked before all that waits at `background` priority.
      const unexplained = refused && status === 403 && endpoint && !fault.doubt && givesNoReason(text);
      if (unexplained || byFirewall(error)) {
        const first = { priority: "interactive", row: { since: since ?? Date.now() } } as const;
        const askRow = () => this.send(endpoint as string, oneRow, first);
        throw await this.firewall.judge(error, `${endpoint} ${oneRow}`, askRow, signal);
      }
      if (refused) {
        reportAuthError(this.options.hooks?.onAuthError, { path: sent.path, error, expiresAt: null });
        throw error;
      }
      const { doubt } = fault;
      if (doubt) {
        // A proxy that refuses to give one row is up all the same. A 408 is IGDB giving up on it.
        if (status >= 400 && status < 500 && status !== 408 && status !== 429) {
          fault.answered();
          continue;
        }
      } else if (!RETRYABLE.has(status) && !(row && status === 408)) throw error;
      // A proxy that has given up retrying has waited for as long as its own client does.
      const over = [PROXY_GAVE_UP, PROXY_TIMED_OUT].some((said) => text.includes(`"error":"${said}"`));
      if (!(await retry(attempt, error, { over }))) {
        throw status === 429
          ? new RateLimitError(`Still rate limited after retrying ${path}`, {
              status,
              endpoint: path,
              query: body,
              cause: error,
            })
          : // Of one row, a 408 would tell the caller that the query is too slow.
            fault.undecided(doubt && !(error instanceof NetworkError) ? doubt : error);
      }
    }
  }
}

/** The global `fetch` once Next.js has patched it, with what it leaves on it for other packages. */
type NextFetch = Fetch & {
  __nextPatched?: boolean;
  __nextGetStaticStore?: () => { getStore(): { cacheComponentsEnabled?: boolean } | undefined };
  _nextOriginalFetch?: Fetch;
};

/** Outside a page, or without Cache Components: asking would only add a failed span to the app's traces. */
function answersEverywhere(next: NextFetch): boolean {
  const pages = next.__nextGetStaticStore?.();
  if (!pages) return false;
  const page = pages.getStore();
  return page === undefined || page.cacheComponentsEnabled === false;
}

/** What a `fetch` rejects an aborted request with, unless it is the reason the request was given. */
async function refusalOf(fetchFn: Fetch): Promise<{ digest?: unknown } | undefined> {
  const reason = new DOMException("igdb-kit asks whether fetch answers here", "AbortError");
  try {
    await fetchFn("data:,", { method: "POST", signal: AbortSignal.abort(reason) });
  } catch (error) {
    if (error !== reason) return error as { digest?: unknown };
  }
  return undefined;
}

/**
 * @internal The platform's `fetch`, for a token: at build, Next.js's own writes answers to
 * `.next/cache` and gives them back to the next build, when the token may be dead.
 */
export function uncachedFetch(): Fetch {
  const fetchFn: NextFetch = globalThis.fetch;
  return fetchFn._nextOriginalFetch ?? fetchFn;
}

/** The endpoint a query reads, the first one's in a multiquery. */
function endpointOf(path: string, body = ""): string | undefined {
  return path === "multiquery" ? body.match(/query\s+(\w+)/)?.[1] : path.replace(/\/count$/, "");
}

/** A scheme. Without its slashes, it is the host that has a port: `localhost:3000/api`. */
const SCHEME = /^[a-z][a-z\d+.-]*:/i;

/** Whether a request can be sent there. A page completes a relative address, as a test's own `fetch` can. */
function isAddress(url: string): boolean {
  // fetch takes `http:` with or without its slashes, and the endpoint's name for a host that is missing.
  if (SCHEME.test(url)) return /^(https?:\/*[^/]|[^:]+:\/\/)/i.test(url);
  try {
    return typeof location !== "undefined" || new Request(url) !== undefined;
  } catch {
    return false;
  }
}

function parseBody(text: string, headers: Headers, context: IGDBErrorOptions): unknown {
  const type = headers.get("content-type");
  // Webhook tests answer in plain text.
  if (type?.startsWith("text/plain") && !/^\s*[[{]/.test(text)) return text;
  try {
    return JSON.parse(text);
  } catch (error) {
    // Typically a proxy URL that answers with an HTML page.
    throw new IGDBError(
      `Response of ${context.endpoint} is not JSON${type ? ` (${type})` : ""}: ${text.slice(0, 100)}`,
      { ...context, cause: error },
    );
  }
}

/** A token error, for one of the requests that waited for the token, with that request's endpoint and query. */
function forRequest(error: unknown, endpoint: string, query: string | undefined): unknown {
  if (!(error instanceof AuthError || error instanceof NetworkError)) return error;
  const options = { status: error.status, details: error.details, endpoint, query, cause: error.cause };
  return error instanceof AuthError
    ? new AuthError(error.message, options)
    : new NetworkError(error.message, options);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
