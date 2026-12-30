import type { EndpointName } from "../generated/schema";
import { type IGDBError, NetworkError, QueryError } from "./errors";
import { DOWN_OR_WRONG, FIREWALL, FIREWALLED, failsAlone, KEY_OR_QUERY } from "./util";

/**
 * How many times in a row IGDB must fail on a query before the query is at fault. It must fail for a
 * third of the retry budget too: a part of IGDB, such as its search, can be down for a while. By
 * default that makes ten seconds, about what the six take.
 */
const REFUSED_AFTER = 6;

/**
 * That third at most, in milliseconds. A proxy with a long budget of its own then refuses the query
 * within the 45 seconds a browser waits for it: past them, the browser would never know why.
 */
const LONGEST_DOUBT = 30_000;

/**
 * @internal How long a client remembers that a firewall refused a text and not its key. Such texts come
 * by the hundred, from who tries a site's search box: in that time none asks for a row of its own, nor
 * goes with the queries of others.
 */
export const AFTER_A_REFUSAL_MS = 10_000;

/** @internal A page that its caller reads again in smaller ones after a {@link PageTimeoutError}. */
export interface HalvablePage {
  /** The endpoint asked for one row once the page has timed out. */
  endpoint: EndpointName;
  /** Whether this error can come from the size of the page. */
  timedOut: (error: NetworkError) => boolean;
}

/**
 * @internal A page timed out while IGDB answered a light query: it takes too long to build, and
 * smaller ones will pass. One that times out because IGDB is down throws a plain `NetworkError`.
 */
export class PageTimeoutError extends NetworkError {
  constructor(failure: NetworkError) {
    super(failure.message, failure);
  }
}

/** @internal What its caller knows of a request. */
export interface FaultOptions {
  /** The request is a page, read again in smaller ones. */
  page?: HalvablePage | undefined;
  /**
   * How many failures in a row put the query at fault. Given for a multiquery alone, which is then
   * sent again in halves: 3, and 1 for each half.
   * @defaultValue `6`
   */
  refusedAfter?: number | undefined;
  /** IGDB can read this query: no failure is its fault. */
  proven?: boolean | undefined;
}

/** @internal What the requests of one client know of its key. */
export interface KeyState {
  /** Until when a 403 is taken for the query's fault. */
  worksUntil: number;
}

/**
 * @internal Whose fault it is when IGDB fails on a request: its own, the query's, the page's or the
 * key's. The next try asks for one row, which tells.
 *
 * A value that IGDB cannot read gets the same 500 as any query while a part of IGDB is down, and a
 * page too long to build times out like all of them do. If the row comes, the page is left to its
 * caller, and the query is refused after a few more failures. If not, IGDB is down: a 500 is no longer
 * held against the query. A multiquery only starts its count again: to cut it refuses none. The
 * methods of a field refuse what IGDB cannot read, so only a query written as a text is judged there.
 *
 * A 403 without a reason is of a refused key, or of a text that a firewall takes for an attack.
 */
export class Fault {
  /** The failure that can be the request's own, while the next try asks for one row. */
  doubt: IGDBError | undefined;
  /** How many times in a row IGDB has failed on the query with a 500 of its own, and since when. */
  private failures = 0;
  private since = 0;
  /** IGDB failed on the last row asked too. */
  private down = false;

  /** `budget` is how long the request is retried, in milliseconds. */
  constructor(
    private readonly path: string,
    private readonly budget: number,
    private readonly options: FaultOptions,
    private readonly key: KeyState,
  ) {}

  /**
   * IGDB failed on the request, or on the row asked in its place, once this much of the retry budget
   * was `spent`. True when it was too long to build the page: one row is asked for, even past the
   * budget. Throws once the query is at fault, within the budget.
   */
  failed(failure: IGDBError, spent: number): boolean {
    if (this.doubt) {
      this.down = true;
      this.failures = 0;
      // Once IGDB is back, a page will be as long to build, and a query as forbidden: one row is asked
      // for until then.
      if (!this.tooLong(this.doubt) && this.doubt.status !== 403) this.doubt = undefined;
      return false;
    }
    if (this.tooLong(failure)) {
      this.doubt = failure;
      return true;
    }
    const { proven, refusedAfter } = this.options;
    const multiquery = refusedAfter !== undefined;
    if (proven || (this.down && !multiquery)) return false;
    if (!isOwn(failure)) {
      this.failures = 0;
      return false;
    }
    if (this.failures++ === 0) this.since = spent;
    // To cut a multiquery refuses none of its queries: it does not wait.
    const waited = multiquery || spent - this.since >= Math.min(this.budget / 3, LONGEST_DOUBT);
    if (spent < this.budget && waited && this.failures >= (refusedAfter ?? REFUSED_AFTER))
      throw new QueryError(`Invalid query on ${this.path}: ${failsAlone(failure.details)}`, failure);
    // The first failure is most often a passing one.
    if (this.failures > 1) this.doubt = failure;
    return false;
  }

  /**
   * The request got a 403 without a reason. True when one row is to be asked for, false when it was
   * that row: the key is refused. Throws when another row has just told that the key works.
   */
  forbidden(refusal: IGDBError): boolean {
    if (this.doubt) return false;
    if (Date.now() < this.key.worksUntil) throw refusedByFirewall(refusal);
    this.doubt = refusal;
    return true;
  }

  /**
   * IGDB answered one row: the query can be sent again. Throws when it is a page too long to build, or
   * when it was forbidden.
   */
  answered(): void {
    const { doubt } = this;
    this.doubt = undefined;
    this.down = false;
    if (doubt && this.tooLong(doubt)) throw new PageTimeoutError(doubt);
    if (doubt?.status !== 403) return;
    this.key.worksUntil = Date.now() + AFTER_A_REFUSAL_MS;
    throw refusedByFirewall(doubt);
  }

  /**
   * What to throw when no time is left: this failure, with both causes when nobody can tell yet. When
   * there was a `doubt`, it is of one row, whose 408 would say that the query is too slow.
   */
  undecided(failure: IGDBError, doubt: IGDBError | undefined): IGDBError {
    const own = doubt && !(failure instanceof NetworkError) ? doubt : failure;
    if (own.status === 403) return new NetworkError(`${own.message}. ${KEY_OR_QUERY}`, failure);
    if (this.options.proven || this.down || !isOwn(own)) return own;
    return new NetworkError(`${own.message}. ${DOWN_OR_WRONG}`, own);
  }

  private tooLong(failure: IGDBError): failure is NetworkError {
    return failure instanceof NetworkError && this.options.page?.timedOut(failure) === true;
  }
}

const refusedByFirewall = (refusal: IGDBError) => new QueryError(`${refusal.message}. ${FIREWALL}`, refusal);

/** @internal Whether a firewall refused the query, as this client found or as `igdbProxy()` says. */
export const byFirewall = (error: unknown): error is QueryError =>
  error instanceof QueryError && error.message.includes(FIREWALLED);

/**
 * @internal Whether the body of a 403 says nothing of why, like the one of IGDB's firewall and of a key
 * that is refused: `{"message":"Forbidden"}`, a web page or nothing. A proxy of one's own often says.
 */
export const givesNoReason = (body: string): boolean =>
  /^\s*(<|$|("?forbidden"?|{\s*"message"\s*:\s*"forbidden"\s*})\s*$)/i.test(body);

/** Whether it is a 500 of IGDB's own: without details, it comes from what stands in front of IGDB. */
function isOwn(failure: IGDBError): failure is NetworkError {
  return failure instanceof NetworkError && failure.status === 500 && failure.details.length > 0;
}
