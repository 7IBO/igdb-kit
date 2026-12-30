import { describe, expect, spyOn, test } from "bun:test";
import { AuthError, NetworkError, QueryError, QueryTimeoutError, RateLimitError } from "../../src";
import {
  Fault,
  type FaultOptions,
  givesNoReason,
  type KeyState,
  PageTimeoutError,
} from "../../src/core/fault";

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
const refusal = new AuthError("Forbidden on games: Forbidden", { status: 403 });
type Outcome = keyof typeof failures | "forbidden" | "answered";
/** What IGDB does with a try: the query, or one row, the `i`th of the request. */
type Igdb = (row: boolean, i: number) => Outcome;

/** The usual retry budget, and a pace at which six failures of a query take a third of it. */
const USUAL = { budget: 30_000, every: 1_200 };

/** A client of which nothing is known yet. */
const fresh = (): KeyState => ({ worksUntil: 0 });

/** The first fifty tries of a request, as the transport makes them: one row while there is a doubt. */
function play(igdb: Igdb, options: FaultOptions = {}, { budget, every } = USUAL, key = fresh()) {
  const fault = new Fault("games", budget, options, key);
  const tries: ("query" | "row")[] = [];
  const outcomes: Outcome[] = [];
  try {
    for (let i = 0; i < 50; i++) {
      const row = fault.doubt !== undefined;
      const outcome = igdb(row, i);
      tries.push(row ? "row" : "query");
      outcomes.push(outcome);
      if (outcome === "forbidden") {
        if (!fault.forbidden(refusal)) throw refusal;
      } else if (outcome !== "answered") fault.failed(failures[outcome], i * every);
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
        "Look for a text in a list of numbers, a list on a decimal field, or a tag above 2147483647",
    );
  });

  test("the query's only after a third of the retry budget, however many failures it takes", () => {
    const { tries, end } = play(wrong, {}, { budget: 30_000, every: 500 });
    expect(end).toBeInstanceOf(QueryError);
    // The last try is the first one of the query made after 10 seconds.
    expect(tries).toHaveLength(22);
    expect(play(wrong, {}, { budget: 30_000, every: 200 }).end).toBeUndefined();
  });

  test("the query's after thirty seconds at most, however long the retry budget", () => {
    for (const budget of [90_000, 300_000, Number.POSITIVE_INFINITY]) {
      const { tries, end } = play(wrong, {}, { budget, every: 1_000 });
      expect(end).toBeInstanceOf(QueryError);
      expect(tries).toHaveLength(32);
    }
  });

  test("what IGDB took to fail another way is no time given to the query", () => {
    // Down for 10 seconds, then for the query alone.
    for (const before of ["down", "gateway", "slow"] as const) {
      const { tries, end } = play(
        (row, i) => (i < 20 ? before : wrong(row, i)),
        {},
        { budget: 30_000, every: 500 },
      );
      expect(end).toBeInstanceOf(QueryError);
      expect(tries).toHaveLength(42);
    }
  });

  test("a multiquery that its caller cuts in halves is given fewer tries, and cut at once", () => {
    const atOnce = { budget: 30_000, every: 0 };
    const batch = play(wrong, { refusedAfter: 3 }, atOnce);
    expect(batch.tries.join(" ")).toBe("query query row query");
    expect(batch.end).toBeInstanceOf(QueryError);
    const half = play(wrong, { refusedAfter: 1 }, atOnce);
    expect(half.tries).toEqual(["query"]);
    expect(half.end).toBeInstanceOf(QueryError);
  });

  test("IGDB's once it fails on one row too, however it does: nothing is held against the query then", () => {
    for (const row of ["own", "down", "gateway", "slow"] as const) {
      const { tries, end, fault } = play((isRow) => (isRow ? row : "own"));
      expect(tries.slice(0, 5)).toEqual(["query", "query", "row", "query", "query"]);
      expect(tries.filter((sent) => sent === "row")).toHaveLength(1);
      expect(end).toBeUndefined();
      expect(fault.undecided(own, undefined)).toBe(own);
    }
  });

  test("a multiquery starts its count again: one of its queries can be at fault all the same", () => {
    for (const row of ["own", "down", "gateway", "slow"] as const) {
      const { tries, end, fault } = play((isRow, i) => (i === 2 ? row : wrong(isRow, i)), {
        refusedAfter: 3,
      });
      expect(tries.join(" ")).toBe("query query row query query row query");
      expect(end).toBeInstanceOf(QueryError);
      expect(fault.undecided(own, undefined).message).toContain("IGDB is down, or the query holds a value");
    }
    // As long as one row fails, the outage is IGDB's.
    const { end, fault } = play((isRow) => (isRow ? "down" : "own"), { refusedAfter: 3 });
    expect(end).toBeUndefined();
    expect(fault.undecided(own, undefined)).toBe(own);
  });

  test("another failure in between starts the count again", () => {
    for (const other of ["down", "gateway", "slow"] as const) {
      // In place of the sixth.
      const { tries, end } = play((row, i) => (i === 9 ? other : wrong(row, i)));
      expect(end).toBeInstanceOf(QueryError);
      expect(tries).toHaveLength(20);
    }
  });

  test("never the query's when IGDB can read it", () => {
    const { tries, end, fault } = play(wrong, { proven: true });
    expect(new Set(tries)).toEqual(new Set(["query"]));
    expect(end).toBeUndefined();
    expect(fault.undecided(own, undefined)).toBe(own);
  });

  test("nobody's once no time is left: the error names both causes", () => {
    const { end, fault } = play(wrong, {}, { budget: 30_000, every: 30_000 });
    expect(end).toBeUndefined();
    const undecided = fault.undecided(own, undefined);
    expect(undecided).toBeInstanceOf(NetworkError);
    expect(undecided).toMatchObject({ status: 500, details: own.details });
    expect(undecided.message).toBe(
      `${own.message}. IGDB is down, or the query holds a value it cannot read: a text in a list of numbers, ` +
        "a list on a decimal field, or a tag above 2147483647",
    );
    // Only for a 500 of IGDB's own.
    expect(fault.undecided(failures.gateway, undefined)).toBe(failures.gateway);
    expect(fault.undecided(new RateLimitError("Rate limited"), undefined)).toBeInstanceOf(RateLimitError);
  });

  test("a page too long to build is left to its caller once one row is answered", () => {
    const outcomes: Outcome[] = ["own", "slow", "own", "down", "slow", "answered"];
    const { tries, end } = play((_, i) => outcomes[i] as Outcome, { page });
    // Whatever one row gets, it is asked for until it is answered.
    expect(tries).toEqual(["query", "query", "row", "row", "row", "row"]);
    expect(end).toBeInstanceOf(PageTimeoutError);
    expect((end as Error).message).toBe(failures.slow.message);
    // As long as it fails too, the outage is IGDB's.
    const never = play((row) => (row ? "own" : "slow"), { page });
    expect(never.fault.undecided(own, failures.slow)).toBe(own);
    // One row is asked for, whatever time was spent.
    const { budget } = USUAL;
    const fault = (options: FaultOptions) => new Fault("games", budget, options, fresh());
    expect(fault({ page }).failed(failures.slow, budget)).toBe(true);
    expect(fault({ page, proven: true }).failed(failures.slow, 0)).toBe(true);
    expect(fault({ page }).failed(own, 0)).toBe(false);
    expect(fault({}).failed(failures.slow, 0)).toBe(false);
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
        { budget: Number.POSITIVE_INFINITY, every: 10_000 },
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

describe("whose fault a 403 without a reason is", () => {
  /** A query that a firewall refuses, one row being answered. */
  const refused: Igdb = (row) => (row ? "answered" : "forbidden");
  const said =
    'Forbidden on games: Forbidden. A firewall refuses this query: it takes texts such as "<svg>", ' +
    '"onclick=" or "../" for an attack';

  test("the query's once one row is answered, whatever the query", () => {
    for (const options of [{}, { proven: true }, { page }, { refusedAfter: 3 }]) {
      const { tries, end, fault } = play(refused, options);
      expect(tries).toEqual(["query", "row"]);
      expect(end).toBeInstanceOf(QueryError);
      expect(end).toMatchObject({ status: 403, message: said, details: [] });
      expect(fault.doubt).toBeUndefined();
    }
  });

  test("the key's once one row is forbidden too", () => {
    for (const options of [{}, { proven: true }, { page }, { refusedAfter: 3 }]) {
      const { tries, end } = play(() => "forbidden", options);
      expect(tries).toEqual(["query", "row"]);
      expect(end).toBe(refusal);
    }
  });

  test("the query's at once for ten seconds after one row has come for another of the same client", () => {
    let now = 1_000_000;
    const clock = spyOn(Date, "now").mockImplementation(() => now);
    try {
      const key = fresh();
      const triesOf = (igdb: Igdb, options: FaultOptions = {}) => {
        const { tries, end } = play(igdb, options, USUAL, key);
        expect(end).toMatchObject({ name: "QueryError", message: said });
        return tries;
      };
      expect(triesOf(refused)).toEqual(["query", "row"]);
      // Whatever these are: a multiquery, half of one, a page. None of them makes the ten seconds longer.
      for (const [after, options] of [
        [0, {}],
        [4_000, { refusedAfter: 3 }],
        [8_000, { refusedAfter: 1 }],
        [9_999, { page }],
      ] as const) {
        now = 1_000_000 + after;
        expect(triesOf(refused, options)).toEqual(["query"]);
      }
      now = 1_010_000;
      expect(triesOf(refused)).toEqual(["query", "row"]);
      // The key of another client can be refused meanwhile.
      expect(play(() => "forbidden").end).toBe(refusal);
    } finally {
      clock.mockRestore();
    }
  });

  test("nobody's when what the row gets tells nothing: an error that can be tried again says both", () => {
    const slow = new QueryTimeoutError("IGDB timed out on games: Request Timeout", { status: 408 });
    const { fault } = play((row) => (row ? "down" : "forbidden"));
    const undecided = fault.undecided(slow, refusal);
    expect(undecided).toBeInstanceOf(NetworkError);
    expect(undecided).toMatchObject({
      status: 408,
      message:
        "Forbidden on games: Forbidden. IGDB then gave no row to tell whether it refuses the key " +
        "or the query",
    });
    // A failure of IGDB's says it all.
    expect(fault.undecided(failures.down, refusal)).toBe(failures.down);
  });

  test("nobody's while IGDB fails on the row: it is asked for until it comes, and the outage is IGDB's", () => {
    for (const row of ["own", "down", "gateway", "slow"] as const)
      for (const options of [{}, { page }, { refusedAfter: 3 }]) {
        const back = play((isRow, i) => (isRow && i < 9 ? row : refused(isRow, i)), options);
        expect(back.tries).toEqual(["query", ...Array.from({ length: 9 }, () => "row" as const)]);
        expect(back.end).toMatchObject({ name: "QueryError", message: said });
        const never = play((isRow) => (isRow ? row : "forbidden"), options);
        expect(never.end).toBeUndefined();
        expect(never.fault.undecided(failures[row], refusal)).toBe(failures[row]);
      }
  });

  test("the query's too when it comes after failures of IGDB", () => {
    for (const before of ["own", "down", "gateway", "slow"] as const) {
      const { tries, end } = play((row, i) => (row ? "answered" : i < 4 ? before : "forbidden"));
      expect(tries.slice(-2)).toEqual(["query", "row"]);
      expect(end).toMatchObject({ name: "QueryError", message: said });
    }
  });

  test("the key's when it is the row asked for after a failure", () => {
    for (const [options, before] of [
      [{}, "own"],
      [{ refusedAfter: 3 }, "own"],
      [{ page }, "slow"],
    ] as const) {
      const { tries, end } = play((row) => (row ? "forbidden" : before), options);
      expect(tries.at(-1)).toBe("row");
      expect(end).toBe(refusal);
    }
  });

  test("is told from its body in no time, however long that is", () => {
    const start = performance.now();
    expect(givesNoReason(`${" ".repeat(100_000)}Sign in to search`)).toBe(false);
    expect(performance.now() - start).toBeLessThan(1_000);
  });
});
