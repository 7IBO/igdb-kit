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
 * What the texts that the firewall was seen to refuse hold, and next to no name of a game: a sign of
 * HTML, also written `%3c` or `&lt;`, a backslash, a path or an address of a server, a command, Java.
 */
const ODD =
  /[<=]|\\(?!")|\.\.\/|\/(?:etc|bin)\/|:\/\/\d|&(?:#|\w+;)|%(?:25)?(?:3c|2[ef]|5c)|%u00|\bon\w+%3d|javascript:|\$(?:\{|home|path|pwd)|[;&|]\s*\w+ -\w|java\.|classloader/i;

/**
 * What a refused text that `ODD` does not know should still hold: a sign that plain words do not. `%` does
 * not count, since igdb-kit writes it between words.
 */
const SIGN = /[^\p{L}\p{M}\p{N}\s"'!?,%_\\-]/u;

/** Whether one of the texts of a query, read with its escapes, holds this. */
const holds = (sign: RegExp, body: string): boolean =>
  body.match(/"(?:\\.|[^"\\])*(?:"|\\?$)/gs)?.some((text) => sign.test(text)) ?? false;

/** @internal Whether the firewall could refuse this query. A guess: it never refuses one itself. */
export const isOdd = (body: string): boolean => holds(ODD, body);

/** @internal Whether it could be the one refused, when none of those sent together is odd. */
export const hasSign = (body: string): boolean => holds(SIGN, body);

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
  /** What each row on its way tells: nothing when the key works, else the failure. */
  private readonly rows = new Map<string, Promise<unknown>>();
  /** When a row last told that the key works, and when a query was last refused. */
  private workedAt = Number.NEGATIVE_INFINITY;
  private refusedAt = Number.NEGATIVE_INFINITY;

  /**
   * Whether this query goes alone, and after the others: it looks like one refused a moment ago. The
   * hundreds of an attack would otherwise fail or delay the queries of everyone.
   */
  apart(body = ""): boolean {
    return recent(this.refusedAt) && isOdd(body);
  }

  /**
   * What a query fails with after such a 403, or after what `igdbProxy()` says of one: a `QueryError`
   * once a row has come, an `AuthError` when the row is refused too. The queries refused meanwhile wait
   * for the same `row`, unless theirs is another: IGDB's search, or one table, can be down alone.
   */
  async judge(
    refusal: IGDBError,
    row: string,
    askRow: () => Promise<RawResponse>,
    signal: AbortSignal | undefined,
  ): Promise<IGDBError> {
    this.refusedAt = Date.now();
    if (byFirewall(refusal)) return refusal;
    if (!recent(this.workedAt)) {
      let asked = this.rows.get(row);
      if (!asked) {
        asked = askRow()
          .then(
            ({ data }) => (Array.isArray(data) ? undefined : data),
            // A key that gets a refusal of another kind has been read.
            (error) => (error instanceof QueryError || error instanceof TierError ? undefined : error),
          )
          .then((failure) => {
            this.rows.delete(row);
            if (failure === undefined) this.workedAt = Date.now();
            return failure;
          });
        this.rows.set(row, asked);
      }
      const cause = await orAborted(asked, signal);
      if (cause instanceof AuthError) return new AuthError(refusal.message, { ...refusal, cause });
      if (cause !== undefined)
        return new NetworkError(`${refusal.message}. ${KEY_OR_QUERY}`, { ...refusal, cause });
    }
    return new QueryError(`${refusal.message}. ${FIREWALL}`, refusal);
  }
}
