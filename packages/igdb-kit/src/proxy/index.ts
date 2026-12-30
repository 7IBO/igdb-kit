import { type Forward, forwardKey, type IGDBClient } from "../client";
import { AuthError, IGDBError, NetworkError, QueueFullError, RateLimitError } from "../core/errors";
import { byFirewall, FIREWALL, KEY_OR_QUERY } from "../core/firewall";
import {
  DOWN_OR_WRONG,
  isAnswer,
  MULTIQUERY_REFUSED,
  PROXY_AUTH_ERROR,
  PROXY_GAVE_UP,
  PROXY_TIMED_OUT,
  readBodyCapped,
  TOO_LONG,
} from "../core/util";
import { type EndpointName, endpoints } from "../generated/schema";

export interface ProxyOptions {
  /** The server-side client whose credentials, limiter, retries and cache the proxy uses. */
  igdb: IGDBClient;
  /**
   * Endpoints the browser may query. Default: all of them. For its games, `searchAll()` reads `games`,
   * `alternative_names`, `game_localizations` and `search`, and each other kind its own endpoint:
   * `characters`, `collections`, `platforms`, `themes`. `match()` reads the first three. A name is looked
   * up in its own endpoint: `g.platforms.named("PS5")` in a filter, and `platforms: ["PS5"]` in
   * `match()`, read `platforms`.
   */
  endpoints?: readonly EndpointName[] | ((endpoint: EndpointName) => boolean) | undefined;
  /**
   * Highest `limit` accepted in a query; 500 is IGDB's own. With a lower one, a query that asks for
   * more is refused, and the methods that read many rows on their own, such as `findByIds()`,
   * `searchAll()` or a filter by name, read them in pages of this size: same answer, more queries.
   * @defaultValue `500`
   */
  maxLimit?: number | undefined;
  /**
   * Allow multiqueries, which the client sends when it batches. When false, the browser client
   * sends its queries one by one after the first refused multiquery, or from the start with
   * `createIGDB({ proxyUrl, multiquery: false })`.
   * @defaultValue `true`
   */
  multiquery?: boolean | undefined;
  /**
   * Largest request body accepted, in bytes. A larger one is answered 413 as soon as it passes the
   * limit, which the browser client splits its batches on.
   * @defaultValue `16_384`
   */
  maxBodyBytes?: number | undefined;
  /**
   * Called for every request before its body is read. Return false to answer 403 (e.g. no session
   * cookie).
   */
  authorize?: ((request: Request) => boolean | Promise<boolean>) | undefined;
  /** Origins allowed to call the proxy from another site. Default: same origin only (no CORS headers). */
  allowOrigin?: string | readonly string[] | ((origin: string) => boolean) | undefined;
  /** Keep IGDB's answers in the client's cache for this long. Default: no caching. */
  cacheTtlMs?: number | undefined;
  /** `Cache-Control` header of successful answers, e.g. `public, max-age=300`. Default: none. */
  cacheControl?: string | undefined;
}

/** Thrown inside the proxy for a request it refuses; answered with IGDB's error format. */
class Refused extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * A fetch-style handler, `(request: Request) => Promise<Response>`, that lets a browser client
 * (`createIGDB({ proxyUrl })`) query IGDB without seeing your credentials. Mount it on a catch-all
 * route (`/api/igdb/*`): the last path segment names the endpoint (`games`, `games/count`, `multiquery`).
 * Only Apicalypse reads are forwarded, never the webhooks API.
 *
 * A query it refuses throws a `QueryError` in the browser. When IGDB or Twitch refuses the proxy's own
 * credentials, it answers 503 with the error `proxy_credentials`, which the browser client throws as
 * an `AuthError`. When the client of the server has given up on IGDB, it answers 503 too, or 429 when
 * the key still sends too many requests, and the browser client throws a `NetworkError` or a
 * `RateLimitError`. The browser sends none of these again: your server has already.
 *
 * ```ts
 * // app/api/igdb/[...path]/route.ts in Next.js
 * export const POST = igdbProxy({ igdb, endpoints: ["games", "platforms"] });
 * // In the browser, with the createIGDB() of igdb-kit/browser
 * const client = createIGDB({ proxyUrl: "/api/igdb" });
 * ```
 */
export function igdbProxy(options: ProxyOptions): (request: Request) => Promise<Response> {
  const forward = (options.igdb as unknown as Record<symbol, Forward | undefined>)[forwardKey];
  if (!forward) throw new IGDBError("igdbProxy needs a client made by createIGDB() with credentials");
  const allowed = endpointFilter(options.endpoints);
  const maxLimit = options.maxLimit ?? 500;
  const maxBodyBytes = options.maxBodyBytes ?? 16_384;

  return async (request) => {
    const cors = corsHeaders(request, options.allowOrigin);
    if (request.method === "OPTIONS" && cors) {
      return new Response(null, {
        status: 204,
        headers: {
          ...cors,
          "Access-Control-Allow-Methods": "POST",
          "Access-Control-Allow-Headers": "Content-Type, Accept",
          "Access-Control-Max-Age": "86400",
        },
      });
    }
    try {
      if (request.method !== "POST") throw new Refused(405, "Only POST is accepted");
      if (options.authorize && !(await options.authorize(request))) throw new Refused(403, "Not authorized");
      const path = pathOf(request.url);
      const body = await readBody(request, maxBodyBytes);
      if (path === "multiquery") {
        if (options.multiquery === false) throw new Refused(403, MULTIQUERY_REFUSED);
        for (const endpoint of multiqueryEndpoints(body)) checkEndpoint(endpoint, allowed);
      } else {
        checkEndpoint(path.replace(/\/count$/, ""), allowed);
      }
      checkLimits(body, maxLimit);

      const response = await forward(path, body, { cacheTtlMs: options.cacheTtlMs, signal: request.signal });
      if (!isAnswer(path, response.data))
        throw new IGDBError(`Response of ${path} is not an answer of IGDB's`, { status: 200 });
      return Response.json(response.data, {
        headers: {
          ...cors,
          ...(response.total === undefined ? {} : { "X-Count": String(response.total) }),
          ...(options.cacheControl ? { "Cache-Control": options.cacheControl } : {}),
        },
      });
    } catch (error) {
      return errorResponse(error, cors);
    }
  };
}

function endpointFilter(option: ProxyOptions["endpoints"]): (endpoint: string) => boolean {
  if (typeof option === "function") return (e) => e in endpoints && option(e as EndpointName);
  if (option) {
    const set = new Set<string>(option);
    return (e) => set.has(e);
  }
  return (e) => e in endpoints;
}

function checkEndpoint(endpoint: string, allowed: (endpoint: string) => boolean): void {
  if (!allowed(endpoint))
    throw new Refused(404, `Endpoint "${endpoint}" is not available through this proxy`);
}

/** `/api/igdb/games/count` -> `games/count`; `/api/igdb/multiquery` -> `multiquery`. */
function pathOf(url: string): string {
  const segments = new URL(url, "http://localhost").pathname.split("/").filter(Boolean);
  const last = segments.at(-1) ?? "";
  if (last === "count" && segments.length >= 2) return `${segments.at(-2)}/count`;
  return last;
}

async function readBody(request: Request, maxBytes: number): Promise<string> {
  const body = await readBodyCapped(request, maxBytes);
  if (body === undefined)
    throw new Refused(413, `Request body larger than ${maxBytes} bytes, this proxy's maximum`);
  return body;
}

const STRING = /"(?:[^"\\]|\\.)*"/g;

/** Endpoints named by the blocks of a multiquery body: `query games/count "name" { ... };`. */
function multiqueryEndpoints(body: string): string[] {
  const found: string[] = [];
  const header = /\s*query\s+([\w/]+)\s+"(?:[^"\\]|\\.)*"\s*\{/y;
  let i = 0;
  while (body.slice(i).trim()) {
    header.lastIndex = i;
    const m = header.exec(body);
    if (!m) throw new Refused(400, "Malformed multiquery");
    found.push((m[1] as string).replace(/\/count$/, ""));
    i = blockEnd(body, header.lastIndex);
    const end = /\s*;?/y;
    end.lastIndex = i;
    end.exec(body);
    i = end.lastIndex;
  }
  if (found.length === 0) throw new Refused(400, "Malformed multiquery");
  return found;
}

/** Index just after the `}` closing a block that starts at `start` (after its `{`). */
function blockEnd(body: string, start: number): number {
  let depth = 1;
  for (let i = start; i < body.length; i++) {
    const c = body[i];
    if (c === '"') {
      for (i++; i < body.length && body[i] !== '"'; i++) if (body[i] === "\\") i++;
    } else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return i + 1;
  }
  throw new Refused(400, "Malformed multiquery");
}

/** Rejects any `limit` above the cap, ignoring text inside strings (a search term, a name). */
function checkLimits(body: string, maxLimit: number): void {
  for (const m of body.replace(STRING, '""').matchAll(/\blimit\s+(\d+)/gi)) {
    if (Number(m[1]) > maxLimit)
      throw new Refused(400, `limit ${m[1]} is above this proxy's maximum of ${maxLimit}`);
  }
}

function corsHeaders(
  request: Request,
  allow: ProxyOptions["allowOrigin"],
): Record<string, string> | undefined {
  const origin = request.headers.get("origin");
  if (!allow || !origin) return undefined;
  const ok =
    allow === "*" ||
    (typeof allow === "string"
      ? allow === origin
      : typeof allow === "function"
        ? allow(origin)
        : allow.includes(origin));
  if (!ok) return undefined;
  return {
    "Access-Control-Allow-Origin": allow === "*" ? "*" : origin,
    "Access-Control-Expose-Headers": "X-Count",
    ...(allow === "*" ? {} : { Vary: "Origin" }),
  };
}

/**
 * Answers in IGDB's error format, so the browser client throws the same error classes. A failure that
 * is not the browser's has a 503: in front of the site, Cloudflare puts its own page in place of a 502
 * or a 504. `error` says that the server's client has done all it could, so that the browser's does
 * not start again. Only what IGDB says of a refused query reaches the browser, and sentences of our
 * own: the page of a server in between can hold an inside address.
 */
function errorResponse(error: unknown, cors: Record<string, string> | undefined): Response {
  const answer = (status: number, body: unknown) => Response.json(body, { status, headers: { ...cors } });
  const unavailable = (message: string, error?: string) => answer(503, { message, error });
  if (error instanceof Refused)
    return answer(error.status, [{ title: "Refused by proxy", status: error.status, cause: error.message }]);
  if (error instanceof AuthError)
    return unavailable("The proxy's Twitch credentials were refused", PROXY_AUTH_ERROR);
  if (error instanceof RateLimitError) return answer(429, { message: error.message, error: PROXY_GAVE_UP });
  // The queue may have room at the next try.
  if (error instanceof QueueFullError) return unavailable(error.message);
  if (!(error instanceof IGDBError)) return unavailable("The proxy's own code failed, such as authorize()");
  const { status, message, details } = error;
  if (error instanceof NetworkError && error.timedOut)
    return unavailable("IGDB did not answer the proxy in time", PROXY_TIMED_OUT);
  if (error instanceof NetworkError || status === undefined) {
    const known = [TOO_LONG, DOWN_OR_WRONG, KEY_OR_QUERY].find((said) => message.endsWith(said));
    const failing = details.length > 0 ? "IGDB is down" : "The proxy could not reach IGDB";
    return unavailable(known ?? failing, PROXY_GAVE_UP);
  }
  const said = `The proxy got a ${status} that is not an answer of IGDB's`;
  if (status < 400) return unavailable(said, PROXY_GAVE_UP);
  if (byFirewall(error)) return answer(status, [{ title: "Forbidden", status, cause: FIREWALL }]);
  // IGDB fails with a 500 on a query it cannot read: refused like any other.
  if (details.length > 0) return answer(status === 500 ? 400 : status, details);
  return answer(status, { message: said });
}
