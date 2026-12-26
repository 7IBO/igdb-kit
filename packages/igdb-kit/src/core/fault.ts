import type { EndpointName } from "../generated/schema";
import { type IGDBError, NetworkError, QueryError } from "./errors";
import { DOWN_OR_WRONG, failsAlone } from "./util";

/**
 * How many times in a row IGDB must fail on a query before the query is at fault. With the pauses in
 * between, it takes about ten seconds: a part of IGDB, such as its search, can be down for a few.
 */
const REFUSED_AFTER = 6;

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
   * How many failures in a row put the query at fault. Default 6. Fewer for a multiquery that is then
   * sent again in halves: 3, and 1 for each half.
   */
  refusedAfter?: number | undefined;
  /** IGDB has answered this query for other rows: no failure is its fault. */
  proven?: boolean | undefined;
}

/**
 * @internal Whose fault it is when IGDB fails on a request: its own, the query's or the page's.
 *
 * A query with a value that IGDB cannot read, such as a text in a list of numbers, gets the same 500
 * as any query while a part of IGDB is down, and a page too long to build times out like all of them
 * do. So the next try asks for one row instead. If IGDB answers, the page is left to its caller, and
 * the query is sent again, then refused after a few more failures. If it does not, IGDB is down: from
 * then on, a 500 is no longer held against the query.
 */
export class Fault {
  /** The failure that can be the request's own, while the next try asks for one row. */
  doubt: NetworkError | undefined;
  /** How many times in a row IGDB has failed on the query with a 500 of its own. */
  private failures = 0;
  /** No 500 is held against the query: IGDB has answered it before, or has failed on one row too. */
  private cleared: boolean;

  constructor(
    private readonly path: string,
    private readonly options: FaultOptions,
  ) {
    this.cleared = options.proven === true;
  }

  /**
   * IGDB failed on the request, or on the row asked in its place. True when it was too long to build
   * the page: one row is asked for, whatever is left of the retry budget. Throws once the query is at
   * fault, `inTime` being whether some is left.
   */
  failed(failure: IGDBError, inTime: boolean): boolean {
    if (this.doubt) {
      // Once IGDB is back, the page will be as long to build: one row is asked for until then.
      if (this.tooLong(this.doubt)) return false;
      this.doubt = undefined;
      this.cleared = true;
      return false;
    }
    if (this.tooLong(failure)) {
      this.doubt = failure;
      return true;
    }
    if (this.cleared) return false;
    if (!isOwn(failure)) {
      this.failures = 0;
      return false;
    }
    this.failures++;
    if (inTime && this.failures >= (this.options.refusedAfter ?? REFUSED_AFTER))
      throw new QueryError(`Invalid query on ${this.path}: ${failsAlone(failure.details)}`, failure);
    // The first failure is most often a passing one.
    if (this.failures > 1) this.doubt = failure;
    return false;
  }

  /** IGDB answered one row: the query can be sent again. Throws when a page was too long to build. */
  answered(): void {
    const { doubt } = this;
    this.doubt = undefined;
    if (doubt && this.tooLong(doubt)) throw new PageTimeoutError(doubt);
  }

  /** What to throw when no time is left: the failure, with both causes when nobody can tell yet. */
  undecided(failure: IGDBError): IGDBError {
    if (this.cleared || !isOwn(failure)) return failure;
    return new NetworkError(`${failure.message}. ${DOWN_OR_WRONG}`, failure);
  }

  private tooLong(failure: IGDBError): failure is NetworkError {
    return failure instanceof NetworkError && this.options.page?.timedOut(failure) === true;
  }
}

/** Whether it is a 500 of IGDB's own: without details, it comes from what stands in front of IGDB. */
function isOwn(failure: IGDBError): failure is NetworkError {
  return failure instanceof NetworkError && failure.status === 500 && failure.details.length > 0;
}
