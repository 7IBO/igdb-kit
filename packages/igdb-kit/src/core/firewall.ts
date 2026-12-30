import type { RawResponse } from "../query/query";
import { AuthError, type IGDBError, NetworkError, QueryError, TierError } from "./errors";
import { orAborted } from "./util";

/**
 * How the reason below starts. A page reads these words in the answer of a server that can have
 * another version of igdb-kit: they never change.
 */
const FIREWALLED = "A firewall refuses this query";

/** What a query is refused for when it gets a 403 that gives no reason, and one row does not. */
export const FIREWALL = `${FIREWALLED}: it takes texts such as "<svg>", "onclick=" or "../" for an attack`;

/** What is added to such a 403 when no row came in time to tell. */
export const KEY_OR_QUERY = "IGDB gave no row to tell whether it refuses the key or the query";

/** How long a client remembers a refusal: who tries a site's search box sends such texts by the hundred. */
const REMEMBERED_MS = 10_000;

/** Whether it was a moment ago. A clock can be set back. */
const recent = (at: number) => Math.abs(Date.now() - at) < REMEMBERED_MS;

/**
 * What nearly all the texts that the firewall was seen to refuse hold, and next to no name of a game: a
 * sign of HTML, also written `%3c` or `&lt;`, a path or an address of a server, a command.
 */
const ODD =
  /[<=\\]|\.\.\/|\/(?:etc|bin)\/|:\/\/\d|&(?:#|\w+;)|%(?:25)?(?:3c|2[ef]|5c)|%u00|javascript:|\$(?:\{|home|path|pwd)|[;&|]\s*\w+ -\w/i;

/** @internal Whether the firewall could refuse this query. A guess: it never refuses one itself. */
export const isOdd = (body: string): boolean =>
  body.match(/"[^"]*"/g)?.some((text) => ODD.test(text)) ?? false;

/** @internal Whether a firewall refused the query, as this client found or as `igdbProxy()` says. */
export const byFirewall = (error: unknown): boolean =>
  error instanceof QueryError && error.message.includes(FIREWALLED);

/**
 * @internal Whether the body of a 403 says nothing of why, like the one of IGDB's firewall and of a key
 * that is refused: `{"message":"Forbidden"}`, a web page or nothing. A proxy of one's own often says.
 */
export const givesNoReason = (body: string): boolean =>
  /^\s*(<|$|("?forbidden"?|{\s*"message"\s*:\s*"forbidden"\s*})\s*$)/i.test(body);

/**
 * @internal What one client knows of the firewall in front of IGDB. It takes some texts for an attack,
 * and refuses their queries as a gateway does a key: with a 403 that gives no reason. One row asked
 * then tells which it is.
 */
export class Firewall {
  /** What that row tells, while it is on its way: nothing when the key works, else the failure. */
  private row: Promise<unknown> | undefined;
  /** When a row last told that the key works, and when a query was last refused. */
  private workedAt = 0;
  private refusedAt = 0;

  /**
   * Whether this query goes alone, and after the others: it looks like one refused a moment ago. The
   * hundreds of an attack would otherwise fail or delay the queries of everyone.
   */
  apart(body = ""): boolean {
    return recent(this.refusedAt) && isOdd(body);
  }

  /**
   * What a query fails with after such a 403, or after what `igdbProxy()` says of one: a `QueryError`
   * once a row has come, an `AuthError` when the row is refused too. Every query refused meanwhile
   * waits for the same row.
   */
  async judge(
    refusal: IGDBError,
    askRow: () => Promise<RawResponse>,
    signal: AbortSignal | undefined,
  ): Promise<IGDBError> {
    this.refusedAt = Date.now();
    if (byFirewall(refusal)) return refusal;
    if (!recent(this.workedAt)) {
      this.row ??= askRow()
        .then(
          ({ data }) => (Array.isArray(data) ? undefined : data),
          // A key that gets a refusal of another kind has been read.
          (error) => (error instanceof QueryError || error instanceof TierError ? undefined : error),
        )
        .then((failure) => {
          this.row = undefined;
          if (failure === undefined) this.workedAt = Date.now();
          return failure;
        });
      const failure = await orAborted(this.row, signal);
      if (failure instanceof AuthError) return refusal;
      if (failure !== undefined)
        return new NetworkError(`${refusal.message}. ${KEY_OR_QUERY}`, { ...refusal, cause: failure });
    }
    return new QueryError(`${refusal.message}. ${FIREWALL}`, refusal);
  }
}
