import { failsAlone, PROXY_AUTH_ERROR, PROXY_TIMED_OUT } from "./util";

/** One entry of the error array IGDB returns for Apicalypse errors (400, 403, 413). */
export interface ApicalypseErrorDetail {
  title: string;
  status: number;
  cause?: string;
  details?: string;
}

export interface IGDBErrorOptions {
  status?: number | undefined;
  details?: ApicalypseErrorDetail[] | undefined;
  /** The Apicalypse body of the failing request, when there is one. */
  query?: string | undefined;
  /** The endpoint asked: `"games"`. */
  endpoint?: string | undefined;
  cause?: unknown;
}

/**
 * Base class of every error of a request, whether IGDB, Twitch or igdb-kit refuses it. Thrown itself
 * for an answer that is not IGDB's, such as a page of HTML at `proxyUrl`.
 *
 * ```ts
 * try {
 *   const game = await igdb.games.select("name").findByIdOrThrow(id);
 * } catch (error) {
 *   if (error instanceof NotFoundError) console.log("No game has this id");
 *   else if (error instanceof IGDBError) console.error(error.name, error.status, error.query);
 *   else throw error;
 * }
 * ```
 */
export class IGDBError extends Error {
  override name = "IGDBError";
  /** The HTTP status, when IGDB, Twitch or a proxy answered. */
  readonly status: number | undefined;
  /** What IGDB says of the error, one entry per problem; empty when it says nothing. */
  readonly details: ApicalypseErrorDetail[];
  /** The Apicalypse text of the failing request, when there is one. */
  readonly query: string | undefined;
  /** The endpoint asked, when there is one: `"games"`. */
  readonly endpoint: string | undefined;

  constructor(message: string, options: IGDBErrorOptions = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.status = options.status;
    this.details = options.details ?? [];
    this.query = options.query;
    this.endpoint = options.endpoint;
  }
}

/**
 * The query was rejected: invalid field, syntax error, `limit` above 500, too many multiquery blocks.
 * Also a filter written as a text that IGDB fails on each time with a 500 while it answers others, and
 * a text that its firewall takes for an attack, such as `"<svg>"`.
 */
export class QueryError extends IGDBError {
  override name = "QueryError";
}

/**
 * `firstOrThrow()` or `findByIdOrThrow()` found nothing, or no row has the name given to `named()`,
 * `developedBy()` or `publishedBy()`.
 */
export class NotFoundError extends IGDBError {
  override name = "NotFoundError";
  /** For names that no row has: the closest ones to each, a typing mistake away or longer, five at most. */
  readonly suggestions: readonly string[];

  constructor(
    message: string,
    options: IGDBErrorOptions & { suggestions?: readonly string[] | undefined } = {},
  ) {
    super(message, options);
    this.suggestions = options.suggestions ?? [];
  }
}

/**
 * IGDB refused a size (413): the response would exceed its 10 MB cap (lower `limit` or select fewer
 * fields), or the request body exceeds 32,000 bytes (send fewer ids). The message says which, and for
 * the response of a query, which `limit` should pass; `raw()` keeps IGDB's message.
 */
export class PayloadTooLargeError extends IGDBError {
  override name = "PayloadTooLargeError";
  /**
   * For a response above 10 MB, a `limit` that should pass: from the weight of the rows of this
   * selection read so far, else half the one refused. Undefined for a request body or a single row.
   */
  readonly suggestedLimit: number | undefined;

  constructor(message: string, options: IGDBErrorOptions & { suggestedLimit?: number | undefined } = {}) {
    super(message, options);
    this.suggestedLimit = options.suggestedLimit;
  }
}

/**
 * The key is missing, invalid or revoked, or the token was still refused after one renewal. Through
 * `proxyUrl`, the proxy's own key.
 */
export class AuthError extends IGDBError {
  override name = "AuthError";
}

/** Still rate limited (429) when the retry budget ran out. */
export class RateLimitError extends IGDBError {
  override name = "RateLimitError";
}

/** The data exists but your API access tier does not include it (403, e.g. `content_safety_*`). */
export class TierError extends IGDBError {
  override name = "TierError";
}

/**
 * IGDB gave up on the query after about 27 s (408), typically a `where` on a deeply expanded field.
 * An answer too long to build ends after 29 s with a 504 instead: igdb-kit reads the pages of
 * `iterate()`, `sync()` and `findByIds()` again in halves, and retries any other query, then throws a
 * `NetworkError`.
 */
export class QueryTimeoutError extends IGDBError {
  override name = "QueryTimeoutError";
}

/**
 * A 5xx or network failure, from IGDB or from Twitch's token endpoint, that persisted until the
 * retry budget ran out. With `igdb-kit/browser`, also when the code that a method downloads at its
 * first call could not come.
 */
export class NetworkError extends IGDBError {
  override name = "NetworkError";
  /** The last attempt got no answer within `attemptTimeoutMs`, of this client or of the proxy's. */
  readonly timedOut: boolean;

  constructor(message: string, options: IGDBErrorOptions & { timedOut?: boolean | undefined } = {}) {
    super(message, options);
    this.timedOut = options.timedOut ?? false;
  }
}

/** The request queue is full (`maxQueueSize`). */
export class QueueFullError extends IGDBError {
  override name = "QueueFullError";
}

/**
 * IGDB's 413 for a request body over 32,000 bytes ("Content Too Large", then "Request Too Large"
 * further up), as opposed to "Payload Too Large: Response size exceeds…" for a response over 10 MB.
 */
const REQUEST_TOO_LARGE = /request too large|content too large|entity too large|request body/i;

/** An error entry with a `title`: the fields IGDB gives it, and no other. */
function toDetail(entry: unknown): ApicalypseErrorDetail[] {
  const { title, status, cause, details } = (entry ?? {}) as Record<string, unknown>;
  if (typeof title !== "string") return [];
  return [
    {
      title,
      ...(typeof status === "number" ? { status } : {}),
      ...(typeof cause === "string" ? { cause } : {}),
      ...(typeof details === "string" ? { details } : {}),
    } as ApicalypseErrorDetail,
  ];
}

/**
 * Turns an IGDB error response into a typed error. IGDB uses two shapes: an array of
 * `{ title, status, cause }` for Apicalypse errors, and `{ message }` from the API gateway (401, 429).
 * The status alone is not enough: a `limit` above 500 is a 403 that has nothing to do with auth. One
 * without a reason is an `AuthError` here, but IGDB's firewall answers the same to a text that it takes
 * for an attack: the client asks for one row to tell them apart.
 *
 * ```ts
 * errorFromResponse(429, '{"message":"Too Many Requests"}') instanceof
 *   RateLimitError; // true
 * ```
 */
export function errorFromResponse(
  status: number,
  bodyText: string,
  context: {
    /** The endpoint asked, kept on the error. */
    endpoint?: string | undefined;
    /** The Apicalypse text sent, kept on the error. */
    query?: string | undefined;
  } = {},
): IGDBError {
  let parsed: unknown;
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    parsed = undefined;
  }
  // Apicalypse errors come as an array; the server's own (a body over the limit, an unknown endpoint)
  // as one object. Another server in between can write one too: only its name is kept apart, except
  // for a 413, where IGDB says its limit.
  const apicalypse = Array.isArray(parsed);
  const said = (Array.isArray(parsed) ? (parsed as unknown[]) : [parsed]).flatMap(toDetail);
  const details = apicalypse || status === 413 ? said : said.map(({ title, status }) => ({ title, status }));
  const gatewayMessage =
    parsed && typeof parsed === "object" && !Array.isArray(parsed) && "message" in parsed
      ? String((parsed as { message: unknown }).message)
      : undefined;
  // What igdbProxy says of a failure of its own, which the app's user can do nothing about.
  const proxyError = (parsed as { error?: unknown } | null | undefined)?.error;

  const detailText = said.map((d) => [d.title, d.cause, d.details].filter(Boolean).join(": ")).join("; ");
  // "Authorization Failure. Have you tried:" goes on in fields of its own.
  const text =
    detailText ||
    gatewayMessage?.replace(/\. Have you tried:$/, "") ||
    bodyText.slice(0, 300) ||
    `HTTP ${status}`;
  const where = context.endpoint ? ` on ${context.endpoint}` : "";
  const options: IGDBErrorOptions = { status, details, ...context };

  if (status === 413) {
    const subject = REQUEST_TOO_LARGE.test(text) && !/response/i.test(text) ? "Request body" : "Response";
    return new PayloadTooLargeError(`${subject} too large${where}: ${text}`, options);
  }
  if (status === 429) return new RateLimitError(`Rate limited${where}: ${text}`, options);
  if (status === 401 || proxyError === PROXY_AUTH_ERROR)
    return new AuthError(`Authentication failed${where}: ${text}`, options);
  if (status === 403 && /tier/i.test(text))
    return new TierError(`Not available in your API tier${where}: ${text}`, options);
  if (status === 408) return new QueryTimeoutError(`IGDB timed out${where}: ${text}`, options);
  if (status >= 500)
    return new NetworkError(`IGDB server error ${status}${where}: ${text}`, {
      ...options,
      timedOut: proxyError === PROXY_TIMED_OUT,
    });
  if (apicalypse && details.length > 0) {
    // igdbProxy passes a 500 of IGDB's own on as a refusal, once it is sure that the query is at fault.
    const reason = details.some((detail) => detail.status === 500) ? failsAlone(details) : text;
    return new QueryError(`Invalid query${where}: ${reason}`, options);
  }
  if (status === 403) return new AuthError(`Forbidden${where}: ${text}`, options);
  return new QueryError(`Request failed with ${status}${where}: ${text}`, options);
}
