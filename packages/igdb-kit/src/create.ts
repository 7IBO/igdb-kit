import {
  type IGDBClient,
  type IGDBClientOptions,
  type IGDBServerClientOptions,
  limiterFor,
  makeClient,
  proxyTransport,
} from "./client";
import { TokenProvider } from "./core/auth";
import { AuthError, IGDBError } from "./core/errors";
import { Transport } from "./core/transport";
import { findBy, findByGames } from "./links/by-game";
import { expand } from "./links/expand";
import { findByExternalIds } from "./query/external";
import { idsNamed, namesToIds, resolveLookups } from "./query/lookups";
import { matchGames } from "./query/match";
import type { Parts } from "./query/parts";
import { popular, popularitySnapshot, weightedPopular } from "./query/popularity";
import { companyCatalog, gameFamily, seriesGames } from "./query/related";
import { releases } from "./query/releases";
import { removedRows } from "./query/removed";
import { searchAll } from "./query/search-all";
import { pagesByIds, pagesOfMatches } from "./query/sync";
import { Webhooks } from "./webhooks/api";

const parts: Parts = {
  byGame: { findBy, findByGames },
  expand: { expand },
  external: { findByExternalIds },
  lookups: { idsNamed, namesToIds, resolveLookups },
  match: { matchGames },
  popularity: { popular, popularitySnapshot, weightedPopular },
  related: { companyCatalog, gameFamily, seriesGames },
  releases: { releases },
  removed: { removedRows },
  searchAll: { searchAll },
  sync: { pagesByIds, pagesOfMatches },
  webhooks: { Webhooks },
};

/**
 * Creates the client (a page can take a lighter one from `igdb-kit/browser`): a query for each of
 * IGDB's endpoints (`igdb.games`, `igdb.platforms`…), `batch()`, `searchAll()`, `defineView()` and
 * `webhooks`. It asks Twitch for the token and renews it, stays under IGDB's rate limit, retries what
 * can be, and groups the queries sent together.
 *
 * ```ts
 * const igdb = createIGDB({
 *   clientId: process.env.TWITCH_CLIENT_ID!,
 *   clientSecret: process.env.TWITCH_CLIENT_SECRET!,
 * });
 * await igdb.games.select("name").findById(1942);
 * // { id: 1942, name: "The Witcher 3: Wild Hunt" }
 * ```
 */
export function createIGDB(options: IGDBClientOptions): IGDBClient {
  // A file that is not type-checked can pass nothing, or the two texts that igdb-api-node takes.
  if (!options) return createIGDB({} as IGDBClientOptions);
  if (typeof options !== "object")
    throw new AuthError(
      "createIGDB() takes an object: createIGDB({ clientId, clientSecret }), or createIGDB({ clientId, accessToken })",
    );
  const transport = options.proxyUrl === undefined ? directTransport(options) : proxyTransport(options);
  return makeClient(options, transport, { part: (name) => parts[name], load: async (name) => parts[name] });
}

function directTransport(options: IGDBServerClientOptions): Transport {
  if (
    !options.dangerouslyAllowBrowser &&
    typeof (globalThis as { document?: unknown }).document !== "undefined"
  ) {
    throw new IGDBError(
      "igdb-kit calls IGDB from the server: in a browser your client secret would leak and IGDB does not allow CORS. " +
        "Pass proxyUrl to go through your own proxy (see igdb-kit/proxy).",
    );
  }
  const key = keyOf(options);
  const { clientId } = key;
  const tokens = new TokenProvider({
    ...key,
    store: options.tokenStore,
    fetch: options.fetch,
    onTokenRefresh: options.hooks?.onTokenRefresh,
    onRetry: options.hooks?.onRetry,
    onAuthError: options.hooks?.onAuthError,
    timeoutMs: options.attemptTimeoutMs,
  });
  return new Transport({
    clientId,
    tokens,
    limiter: limiterFor(clientId, options.limiter),
    fetch: options.fetch,
    baseUrl: options.baseUrl,
    retryTimeoutMs: options.retryTimeoutMs,
    attemptTimeoutMs: options.attemptTimeoutMs,
    hooks: options.hooks,
  });
}

/**
 * The key, checked when the client is created rather than by Twitch at the first query. A message
 * never holds its value: the error of a header with a line break would, in Node.js.
 */
function keyOf(options: IGDBServerClientOptions) {
  const text = (name: "clientId" | "clientSecret" | "accessToken"): string => {
    const value: unknown = options[name] ?? "";
    if (typeof value !== "string")
      throw new AuthError(`createIGDB() takes a text as ${name}, got ${kindOf(value)}`);
    // Read from a file or a command, it often ends with a line break, which Twitch refuses.
    const trimmed = value.trim();
    if (/[^ -ÿ]/.test(trimmed))
      throw new AuthError(`createIGDB(): ${name} holds a line break or a letter that no key has`);
    return trimmed;
  };
  const clientId = text("clientId");
  const clientSecret = text("clientSecret");
  const accessToken = text("accessToken");
  if (clientId && (clientSecret || accessToken)) return { clientId, clientSecret, accessToken };
  const secret = "accessToken" in options && !("clientSecret" in options) ? "accessToken" : "clientSecret";
  const missing = [clientId ? [] : "clientId", clientSecret || accessToken ? [] : secret].flat();
  throw new AuthError(
    `createIGDB() got no ${missing.join(" and no ")}. Are the environment variables set where this code runs? ` +
      "Node.js reads a .env file only with --env-file=.env. " +
      "How to get a key: https://igdb-kit.7ibo.dev/guides/raw-api#get-a-key",
  );
}

/** What a value is, without the value. */
function kindOf(value: unknown): string {
  if (Array.isArray(value)) return "a list";
  if ("then" in Object(value)) return "a promise: await it first";
  return typeof value === "object" ? "an object" : `a ${typeof value}`;
}
