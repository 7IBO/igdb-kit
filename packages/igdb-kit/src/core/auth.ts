import { AuthError, NetworkError } from "./errors";
import { type Fetch, reportAuthError, type TransportHooks, uncachedFetch } from "./transport";
import { backoffDelay, sleep } from "./util";

export interface StoredToken {
  token: string;
  /** Expiry as a Unix timestamp in milliseconds. */
  expiresAt: number;
}

/**
 * Where the app access token lives. The default keeps it in memory; a shared store (Redis, a database)
 * lets every process reuse one token, which matters because Twitch keeps only 25 active tokens per app.
 */
export interface TokenStore {
  /** The token last kept, or null. */
  get(): Promise<StoredToken | null>;
  /** Keeps a new token, with `expiresAt` in milliseconds. */
  set(value: StoredToken): Promise<void>;
  /** Removes the token, only if it is still `token` (another process may have renewed it already). */
  delete(token: string): Promise<void>;
  /**
   * Optional cross-process lock so only one process asks Twitch for a token. Resolves to a release
   * function, or null if the lock is held elsewhere (the caller then waits and re-reads the store).
   */
  lock?(ttlMs: number): Promise<(() => Promise<void>) | null>;
}

/**
 * The default token store: the token lives in this process only, and each process asks Twitch for its
 * own.
 *
 * ```ts
 * const tokenStore = memoryTokenStore();
 * const igdb = createIGDB({ clientId, clientSecret, tokenStore });
 * ```
 *
 * A store of your own has the same functions. With Cloudflare Workers KV:
 *
 * ```ts
 * const kvTokenStore = (kv: KVNamespace, key = "igdb-token"): TokenStore => ({
 *   get: () => kv.get<StoredToken>(key, "json"),
 *   set: (token) =>
 *     kv.put(key, JSON.stringify(token), {
 *       expiration: Math.floor(token.expiresAt / 1000),
 *     }),
 *   async delete(token) {
 *     const kept = await kv.get<StoredToken>(key, "json");
 *     if (kept?.token === token) await kv.delete(key);
 *   },
 * });
 * ```
 *
 * KV has no lock and takes up to a minute to show a write everywhere, so Workers that start together
 * may each ask for a token before they share one.
 */
export function memoryTokenStore(): TokenStore {
  let current: StoredToken | null = null;
  return {
    async get() {
      return current;
    },
    async set(value) {
      current = value;
    },
    async delete(token) {
      if (current?.token === token) current = null;
    },
  };
}

export interface TokenProviderOptions {
  clientId: string;
  clientSecret?: string | undefined;
  /** A fixed token. Disables renewal; a 401 then throws `AuthError`. */
  accessToken?: string | undefined;
  store?: TokenStore | undefined;
  fetch?: Fetch | undefined;
  /** Renew in the background when less than this share of the lifetime is left. Default 0.05 (~3 days). */
  refreshThreshold?: number | undefined;
  onTokenRefresh?: ((info: { expiresAt: number }) => void) | undefined;
  /** Twitch refused the credentials. */
  onAuthError?: TransportHooks["onAuthError"] | undefined;
  /** A renewal ahead of expiry failed: the next one waits `delayMs`. */
  onRetry?: ((info: { path: string; attempt: number; delayMs: number; reason: unknown }) => void) | undefined;
  tokenUrl?: string | undefined;
  /** How long one try may take, and another process that asks is waited for: 10 s, or less if set so. */
  timeoutMs?: number | undefined;
}

const TWITCH_TOKEN_URL = "https://id.twitch.tv/oauth2/token";

/** Twitch is not waited for as long as a large answer of IGDB's. */
const LONGEST_TRY_MS = 10_000;

/**
 * Hands out a valid token, asking Twitch once at a time even when many requests wait for it.
 *
 * It never tries again by itself: each request does, for as long as it retries IGDB. They share the
 * pause after a try that failed, so that a hundred of them ask Twitch no more often than one.
 */
export class TokenProvider {
  private readonly store: TokenStore;
  private readonly fetchFn: Fetch;
  private inflight: Promise<StoredToken> | null = null;
  /** Until when the token in use works, while `inflight` is a renewal ahead of expiry. */
  private validUntil: number | null = null;
  private lifetime = 60 * 24 * 3600 * 1000;
  private readonly timeoutMs: number;
  /** Tries that failed in a row, when the next one may start, and the next renewal ahead of expiry. */
  private failures = 0;
  private askAfter = 0;
  private renewAfter = 0;

  constructor(private readonly options: TokenProviderOptions) {
    this.store = options.store ?? memoryTokenStore();
    this.fetchFn = options.fetch ?? uncachedFetch();
    this.timeoutMs = Math.min(options.timeoutMs ?? LONGEST_TRY_MS, LONGEST_TRY_MS);
  }

  get canRefresh(): boolean {
    return !this.options.accessToken;
  }

  /** What is left of the pause after a try that failed. */
  get pauseMs(): number {
    return Math.max(0, this.askAfter - Date.now());
  }

  async getToken(signal?: AbortSignal): Promise<string> {
    if (this.options.accessToken) return this.options.accessToken;
    const now = Date.now();
    const stored = await this.store.get();
    if (stored && stored.expiresAt > now + 60_000) {
      const threshold = this.options.refreshThreshold ?? 0.05;
      if (stored.expiresAt - now < this.lifetime * threshold && now >= this.renewAfter && !this.inflight) {
        // Renew ahead of time without making this request wait.
        this.refresh(undefined, stored.expiresAt).catch((error: unknown) => this.renewalFailed(error));
      }
      return stored.token;
    }
    return (await this.refresh(signal)).token;
  }

  /**
   * The token still works, so the next renewal waits 1 min, then 2, 4... up to 30 min, instead of
   * starting again with every request.
   */
  private renewalFailed(error: unknown): void {
    const delayMs = Math.min(60_000 * 2 ** (this.failures - 1), 30 * 60_000);
    this.renewAfter = Date.now() + delayMs;
    try {
      this.options.onRetry?.({ path: "oauth2/token", attempt: this.failures, delayMs, reason: error });
    } catch {
      // ignored
    }
  }

  /** Called after a 401: drops `token` (if nobody replaced it yet) and fetches a new one. */
  async invalidate(token: string, signal?: AbortSignal): Promise<string> {
    if (!this.canRefresh) throw new AuthError("The provided accessToken was rejected (401)");
    await this.store.delete(token);
    const stored = await this.store.get();
    if (stored && stored.token !== token && stored.expiresAt > Date.now()) return stored.token;
    return (await this.refresh(signal)).token;
  }

  /**
   * `validUntil`: a renewal ahead of expiry, while the stored token works until then. A request that
   * needs a new token now and joins it makes its refusal one that fails requests.
   */
  private refresh(signal?: AbortSignal, validUntil?: number): Promise<StoredToken> {
    if (this.inflight) {
      if (validUntil === undefined) this.validUntil = null;
    } else this.validUntil = validUntil ?? null;
    this.inflight ??= this.ask()
      .catch((error: unknown) => {
        if (error instanceof AuthError)
          reportAuthError(this.options.onAuthError, {
            path: "oauth2/token",
            error,
            expiresAt: this.validUntil,
          });
        throw error;
      })
      .finally(() => {
        this.inflight = null;
      });
    const { inflight } = this;
    if (!signal) return inflight;
    return new Promise((resolve, reject) => {
      const onAbort = () => reject(signal.reason);
      if (signal.aborted) onAbort();
      signal.addEventListener("abort", onAbort, { once: true });
      inflight.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
    });
  }

  /** One try, once the pause after the last one is over. */
  private async ask(): Promise<StoredToken> {
    try {
      // Read ahead of the pause: a token that another process stores meanwhile is then a new one.
      const before = await this.store.get();
      if (this.pauseMs > 0) await sleep(this.pauseMs);
      const token = await this.refreshWithLock(before);
      this.failures = 0;
      return token;
    } catch (error) {
      this.failures++;
      // A refusal fails the requests that wait, and the next one hears it as soon.
      if (error instanceof NetworkError) this.askAfter = Date.now() + backoffDelay(this.failures, 250, 3_000);
      throw error;
    }
  }

  private async refreshWithLock(before: StoredToken | null): Promise<StoredToken> {
    /** The token that another process has stored since, if any. */
    const renewed = async () => {
      const current = await this.store.get();
      const isNew = current && current.token !== before?.token && current.expiresAt > Date.now() + 60_000;
      return isNew ? current : undefined;
    };
    if (!this.store.lock) return (await renewed()) ?? this.fetchAndStore();
    const until = Date.now() + this.timeoutMs;
    while (Date.now() < until) {
      const release = await this.store.lock(15_000);
      if (release) {
        try {
          return (await renewed()) ?? (await this.fetchAndStore());
        } finally {
          await release();
        }
      }
      // Another process is renewing: wait for its token to show up in the store.
      await sleep(200);
      const current = await renewed();
      if (current) return current;
    }
    return this.fetchAndStore();
  }

  private async fetchAndStore(): Promise<StoredToken> {
    const token = await this.fetchToken();
    await this.store.set(token);
    try {
      this.options.onTokenRefresh?.({ expiresAt: token.expiresAt });
    } catch {
      // ignored: the token is stored, and the request that needed it goes on
    }
    return token;
  }

  private async fetchToken(): Promise<StoredToken> {
    // Called on its own, as in the transport.
    const { fetchFn } = this;
    let res: Response;
    let text: string;
    try {
      // Its own timeout, not a caller's signal: every request waiting for the token shares it.
      res = await fetchFn(this.options.tokenUrl ?? TWITCH_TOKEN_URL, {
        method: "POST",
        body: new URLSearchParams({
          client_id: this.options.clientId,
          client_secret: this.options.clientSecret ?? "",
          grant_type: "client_credentials",
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      text = await res.text();
    } catch (error) {
      throw new NetworkError(
        `Could not obtain a Twitch token: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
    }
    const said = answered(text);
    const { status } = res;
    if (res.ok && typeof said.access_token === "string") {
      this.lifetime = Number(said.expires_in) * 1000;
      return { token: said.access_token, expiresAt: Date.now() + this.lifetime };
    }
    if (status >= 500 || status === 429)
      throw new NetworkError(`Twitch token endpoint returned ${status}`, { status });
    // Twitch's own refusals repeat the status beside the reason.
    const reason = !res.ok && said.status === status && typeof said.message === "string" && said.message;
    // Never a token in an error, such as one that a proxy wraps.
    const page = res.ok && text.includes("token") ? "" : text.trim().slice(0, 200);
    const message = reason
      ? `Twitch refused the key (${status}, ${reason.slice(0, 200)}). Compare it with your application's, ` +
        "where a new secret cancels the one before: https://dev.twitch.tv/console/apps"
      : `The token request got a ${status} that does not look like Twitch's, perhaps from a proxy or a ` +
        `firewall in between${page && `: ${page}`}`;
    // A page in place of a token can be gone at the next try, not at the fourth.
    throw res.ok && this.failures < 3
      ? new NetworkError(message, { status })
      : new AuthError(message, { status });
  }
}

/** What an answer holds: nothing when it is not JSON, as a page that a network shows in Twitch's place. */
function answered(text: string): { readonly [key: string]: unknown } {
  try {
    return JSON.parse(text) ?? {};
  } catch {
    return {};
  }
}
