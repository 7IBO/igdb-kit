import { describe, expect, test } from "bun:test";
import { NetworkError, QueryError, RateLimitError } from "../../src";
import { Fault, type FaultOptions, PageTimeoutError } from "../../src/core/fault";

const own = new NetworkError(
  "IGDB server error 500 on games: Internal Server Error: Unexpected Server Error",
  {
    status: 500,
    details: [{ title: "Internal Server Error", status: 500, cause: "Unexpected Server Error" }],
  },
);
const failures = {
  /** A 500 of IGDB's own. */
  own,
  down: new NetworkError("IGDB server error 503 on games: Service Unavailable", { status: 503 }),
  gateway: new NetworkError("IGDB server error 500 on games: Internal server error", { status: 500 }),
  slow: new NetworkError("IGDB server error 504 on games: Endpoint request timed out", { status: 504 }),
};
type Outcome = keyof typeof failures | "answered";
/** What IGDB does with a try: the query, or one row, the `i`th of the request. */
type Igdb = (row: boolean, i: number) => Outcome;

/** The usual retry budget, and what is left of it once a third is spent. */
const BUDGET = 30_000;
const LATE = 20_000;

/**
 * The first fifty tries of a request, as the transport makes them: one row while there is a doubt.
 * `left` is what is left of the retry budget at each.
 */
function play(igdb: Igdb, options: FaultOptions = {}, left: (i: number) => number = () => LATE) {
  const fault = new Fault("games", BUDGET, options);
  const tries: ("query" | "row")[] = [];
  const outcomes: Outcome[] = [];
  try {
    for (let i = 0; i < 50; i++) {
      const row = fault.doubt !== undefined;
      const outcome = igdb(row, i);
      tries.push(row ? "row" : "query");
      outcomes.push(outcome);
      if (outcome !== "answered") fault.failed(failures[outcome], left(i));
      else if (row) fault.answered();
      else break;
    }
  } catch (end) {
    return { fault, tries, outcomes, end };
  }
  return { fault, tries, outcomes, end: undefined };
}

/** A query that IGDB cannot read, while it answers others. */
const wrong: Igdb = (row) => (row ? "answered" : "own");
const page = { endpoint: "games", timedOut: (error: NetworkError) => error.status === 504 } as const;

describe("whose fault a 500 of IGDB's is", () => {
  test("the query's after six in a row, one row being answered before each from the third on", () => {
    const { tries, end } = play(wrong);
    expect(tries.join(" ")).toBe("query query row query row query row query row query");
    expect(end).toBeInstanceOf(QueryError);
    expect(end).toMatchObject({ status: 500, details: own.details });
    expect((end as Error).message).toBe(
      "Invalid query on games: IGDB answers others and fails on this one each time (500 Unexpected Server Error). " +
        "Look for a text in a list of numbers, or a list on a decimal field",
    );
  });

  test("the query's only once a third of the retry budget is spent, however many failures it takes", () => {
    const { tries, end } = play(wrong, {}, (i) => BUDGET - i * 500);
    expect(end).toBeInstanceOf(QueryError);
    // The last try is the first one made after 10 seconds.
    expect(tries).toHaveLength(22);
    expect(play(wrong, {}, () => LATE + 1).end).toBeUndefined();
  });

  test("a multiquery that its caller cuts in halves is given fewer tries, and cut at once", () => {
    const batch = play(wrong, { refusedAfter: 3 }, () => BUDGET);
    expect(batch.tries.join(" ")).toBe("query query row query");
    expect(batch.end).toBeInstanceOf(QueryError);
    const half = play(wrong, { refusedAfter: 1 }, () => BUDGET);
    expect(half.tries).toEqual(["query"]);
    expect(half.end).toBeInstanceOf(QueryError);
  });

  test("IGDB's once it fails on one row too, however it does: nothing is held against the query then", () => {
    for (const row of ["own", "down", "gateway", "slow"] as const) {
      const { tries, end, fault } = play((isRow) => (isRow ? row : "own"));
      expect(tries.slice(0, 5)).toEqual(["query", "query", "row", "query", "query"]);
      expect(tries.filter((sent) => sent === "row")).toHaveLength(1);
      expect(end).toBeUndefined();
      expect(fault.undecided(own)).toBe(own);
    }
  });

  test("a multiquery starts its count again: one of its queries can be at fault all the same", () => {
    for (const row of ["own", "down", "gateway", "slow"] as const) {
      const { tries, end, fault } = play((isRow, i) => (i === 2 ? row : wrong(isRow, i)), {
        refusedAfter: 3,
      });
      expect(tries.join(" ")).toBe("query query row query query row query");
      expect(end).toBeInstanceOf(QueryError);
      expect(fault.undecided(own).message).toContain("IGDB is down, or the query holds a value");
    }
    // As long as one row fails, the outage is IGDB's.
    const { end, fault } = play((isRow) => (isRow ? "down" : "own"), { refusedAfter: 3 });
    expect(end).toBeUndefined();
    expect(fault.undecided(own)).toBe(own);
  });

  test("another failure in between starts the count again", () => {
    for (const other of ["down", "gateway", "slow"] as const) {
      // In place of the sixth.
      const { tries, end } = play((row, i) => (i === 9 ? other : wrong(row, i)));
      expect(end).toBeInstanceOf(QueryError);
      expect(tries).toHaveLength(20);
    }
  });

  test("never the query's when IGDB has answered it for other rows", () => {
    const { tries, end, fault } = play(wrong, { proven: true });
    expect(new Set(tries)).toEqual(new Set(["query"]));
    expect(end).toBeUndefined();
    expect(fault.undecided(own)).toBe(own);
  });

  test("nobody's once no time is left: the error names both causes", () => {
    const { end, fault } = play(wrong, {}, () => 0);
    expect(end).toBeUndefined();
    const undecided = fault.undecided(own);
    expect(undecided).toBeInstanceOf(NetworkError);
    expect(undecided).toMatchObject({ status: 500, details: own.details });
    expect(undecided.message).toBe(
      `${own.message}. IGDB is down, or the query holds a value it cannot read: a text in a list of numbers, ` +
        "or a list on a decimal field",
    );
    // Only for a 500 of IGDB's own.
    expect(fault.undecided(failures.gateway)).toBe(failures.gateway);
    expect(fault.undecided(new RateLimitError("Rate limited"))).toBeInstanceOf(RateLimitError);
  });

  test("a page too long to build is left to its caller once one row is answered", () => {
    const outcomes: Outcome[] = ["own", "slow", "own", "down", "slow", "answered"];
    const { tries, end } = play((_, i) => outcomes[i] as Outcome, { page });
    // Whatever one row gets, it is asked for until it is answered.
    expect(tries).toEqual(["query", "query", "row", "row", "row", "row"]);
    expect(end).toBeInstanceOf(PageTimeoutError);
    expect((end as Error).message).toBe(failures.slow.message);
    // One row is asked for, whatever is left of the time.
    expect(new Fault("games", BUDGET, { page }).failed(failures.slow, 0)).toBe(true);
    expect(new Fault("games", BUDGET, { page, proven: true }).failed(failures.slow, LATE)).toBe(true);
    expect(new Fault("games", BUDGET, { page }).failed(own, LATE)).toBe(false);
    expect(new Fault("games", BUDGET, {}).failed(failures.slow, LATE)).toBe(false);
  });

  test("in any order, a query is refused after so many in a row, never once one row has failed", () => {
    let seed = 1;
    const random = () => {
      seed = (seed * 48_271) % 2_147_483_647;
      return seed / 2_147_483_647;
    };
    const others = ["own", "answered", "down", "gateway"] as const;
    const refusals = { 1: 0, 3: 0, 6: 0 };
    for (let run = 0; run < 3_000; run++) {
      const after = ([1, 3, 6] as const)[run % 3] as 1 | 3 | 6;
      const refusedAfter = after === 6 ? undefined : after;
      const { tries, outcomes, end } = play(
        (row, i) => (random() < 0.85 ? wrong(row, i) : (others[Math.floor(random() * 4)] as Outcome)),
        { refusedAfter },
      );
      const rowFailed = outcomes
        .map((outcome, i) => tries[i] === "row" && outcome !== "answered")
        .lastIndexOf(true);
      const last = outcomes.filter((_, i) => tries[i] === "query" && i > rowFailed).slice(-after);
      const inARow = last.length === after && last.every((outcome) => outcome === "own");
      // A multiquery is only cut: a row that failed starts its count again.
      expect(end instanceof QueryError).toBe(inARow && (rowFailed === -1 || refusedAfter !== undefined));
      if (end) refusals[after]++;
    }
    for (const count of Object.values(refusals)) expect(count).toBeGreaterThan(100);
  });
});
