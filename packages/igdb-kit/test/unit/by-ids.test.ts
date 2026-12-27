import { describe, expect, spyOn, test } from "bun:test";
import { IGDBError, LocalLimiter, NetworkError, NotFoundError, QueryError } from "../../src";
import { Batcher } from "../../src/batch/batcher";
import type { QueryRequest } from "../../src/query/query";
import {
  apicalypseError,
  type Call,
  endpointTimedOut,
  isProbe,
  mockFetch,
  noAnswer,
  testClient,
} from "./helpers";

/** Rows 1 to 2,000 of any endpoint, named after it, by id or by list of ids. */
function api(refuse?: (call: Call, ids: number[]) => Response | Promise<Response> | undefined) {
  return mockFetch((call) => {
    const table = call.url.split("/").pop();
    const ids = [...(call.body.match(/id = \(?([\d,]+)/)?.[1] ?? "").matchAll(/\d+/g)].map(Number);
    const rows = ids.filter((id) => id <= 2000).map((id) => ({ id, name: `${table} ${id}` }));
    // IGDB answers in its own order.
    return refuse?.(call, ids) ?? Response.json(rows.reverse());
  });
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const sent = (calls: Call[]) => calls.map((call) => [call.url.split("/").pop(), call.body]);
/** The `limit` of each request, but the one row asked for after a page that timed out. */
const limits = (calls: Call[]) =>
  calls.flatMap((call) => (isProbe(call) ? [] : [Number(call.body.match(/limit (\d+)/)?.[1])]));

describe("rows asked for by id at the same time", () => {
  test("findById() with the same fields are one query, and each gets its row", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    const found = await Promise.all(range(1, 60).map((id) => igdb.games.select("name").findById(id)));
    expect(found).toEqual(range(1, 60).map((id) => ({ id, name: `games ${id}` })));
    expect(sent(mock.calls)).toEqual([
      ["games", `fields name; where id = (${range(1, 60).join(",")}); limit 60;`],
    ]);
  });

  test("a row that several ask for is asked once, and the one that has none says so alone", async () => {
    const mock = api();
    const names = testClient(mock.fetch).games.select("name");
    const [one, list, none, missing] = await Promise.all([
      names.findById(2).execute(),
      names.findByIds([3, 2, 9999]).execute(),
      names.findById(9998).execute(),
      names
        .findByIdOrThrow(9997)
        .execute()
        .catch((error) => error),
    ]);
    expect(one).toEqual({ id: 2, name: "games 2" });
    expect(list.map((game) => game.id)).toEqual([3, 2]);
    expect(none).toBeNull();
    expect(missing).toBeInstanceOf(NotFoundError);
    expect(sent(mock.calls)).toEqual([["games", "fields name; where id = (2,3,9999,9998,9997); limit 5;"]]);
  });

  test("a row that several ask for is each one's own", async () => {
    const mock = api();
    const names = testClient(mock.fetch).games.select("name");
    const mark = (row: object | null): object | null => row && Object.assign(row, { mine: true });
    const [marked, list, again] = await Promise.all([
      names.findById(2).then(mark),
      names.findByIds([3, 2]).execute(),
      names.findById(2).execute(),
    ]);
    expect(marked).toEqual({ id: 2, name: "games 2", mine: true });
    expect(list).toEqual([
      { id: 3, name: "games 3" },
      { id: 2, name: "games 2" },
    ]);
    expect(again).toEqual({ id: 2, name: "games 2" });
    expect(mock.calls).toHaveLength(1);
  });

  test("sync({ ids }) keeps its id order when its rows come with another query's", async () => {
    const mock = api();
    const names = testClient(mock.fetch).games.select("name", "id");
    const pages: { id: number }[][] = [];
    const read = async () => {
      for await (const page of names.sync({ ids: [30, 10, 20] })) pages.push(page);
    };
    await Promise.all([names.findById(40).execute(), read()]);
    expect(pages.map((page) => page.map((game) => game.id))).toEqual([[10, 20, 30]]);
    expect(sent(mock.calls)).toEqual([["games", "fields name,id; where id = (40,10,20,30); limit 4;"]]);
  });

  test("other fields, another where or another endpoint make another query", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    const released = igdb.games.select("name").where((g) => g.game_status.eq(0));
    await Promise.all([
      igdb.games.select("name").findById(1),
      igdb.games.select("name").findById(2),
      igdb.games.select("slug").findById(3),
      released.findById(4),
      released.findById(5),
      igdb.platforms.select("name").findById(6),
      igdb.games.select("*").exclude("tags").findById(7),
      igdb.games.select("*").exclude("summary").findById(8),
    ]);
    expect(mock.calls).toHaveLength(1);
    const queries = mock.calls[0]?.body.split("\n").map((line) => line.match(/\{ (.*) \}/)?.[1]);
    expect(queries?.sort()).toEqual([
      "fields *; exclude summary; where id = 8; limit 1;",
      "fields *; exclude tags; where id = 7; limit 1;",
      "fields name; where (game_status = 0) & (id = (4,5)); limit 2;",
      "fields name; where id = (1,2); limit 2;",
      "fields name; where id = 6; limit 1;",
      "fields slug; where id = 3; limit 1;",
    ]);
  });

  test("a query holds 500 ids at most, and fewer when the rows are heavy", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    const limits = () =>
      mock.calls
        .splice(0)
        .flatMap((call) => [...call.body.matchAll(/limit (\d+);/g)].map((m) => Number(m[1])))
        .sort((a, b) => b - a);
    const found = await Promise.all(range(1, 1200).map((id) => igdb.games.select("name").findById(id)));
    expect(found.map((game) => game?.id)).toEqual(range(1, 1200));
    expect(limits()).toEqual([500, 500, 200]);
    // Two relations read whole: 10.5 KB a row before any answer, and 4 MB a page.
    await Promise.all(range(1, 500).map((id) => igdb.games.select("*", "cover.*", "videos.*").findById(id)));
    expect(limits()).toEqual([380, 120]);
  });

  test("the ids stop before IGDB's body limit when the filter is long", async () => {
    const mock = api((call) =>
      call.body.length > 32_000
        ? apicalypseError(413, "Payload Too Large", "Request size exceeds 32KB")
        : undefined,
    );
    const hidden = range(100_000, 104_300);
    const shown = testClient(mock.fetch)
      .games.select("name")
      .where((g) => g.id.notIn(...hidden));
    const found = await Promise.all(range(1, 1000).map((id) => shown.findById(id)));
    expect(found.map((game) => game?.id)).toEqual(range(1, 1000));
    expect(mock.calls.every((call) => call.body.length <= 32_000)).toBe(true);
    expect(mock.calls.length).toBeLessThan(6);
  });

  test("a fault while they are put together fails them, and nothing else", async () => {
    // Thrown in a timer, it would stop the process.
    const batcher = new Batcher(async () => ({ data: [{ id: 3 }] }));
    const request = (id: number, body: string): QueryRequest => ({
      endpoint: "games",
      path: "games",
      body,
      kind: "list",
      hasSearch: false,
      fields: [],
      limit: 1,
      byIds: {
        ids: [id],
        like: "",
        request: () => {
          throw new QueryError("too long");
        },
      },
    });
    const results = await Promise.allSettled(
      [1, 2].map((id) => batcher.run(request(id, `where id = ${id};`))),
    );
    expect(results.map((r) => r.status === "rejected" && String(r.reason))).toEqual(
      Array(2).fill("QueryError: too long"),
    );
    expect(await batcher.run({ ...request(3, "where id = 3;"), byIds: undefined })).toEqual({
      data: [{ id: 3 }],
    });
  });

  test("an id no row can have finds nothing, alone or with others", async () => {
    // IGDB refuses it alone, not in a list.
    const mock = api((call) =>
      / = 9{10}/.test(call.body) ? apicalypseError(400, "Invalid filter operation") : undefined,
    );
    const names = testClient(mock.fetch).games.select("name");
    expect(await names.findById(9_999_999_999)).toBeNull();
    expect(await Promise.all([names.findById(9_999_999_999), names.findById(1)])).toEqual([
      null,
      { id: 1, name: "games 1" },
    ]);
    await expect(names.findByIdOrThrow(2_147_483_648).execute()).rejects.toThrow(NotFoundError);
    await names.findById(2_147_483_647);
    expect(sent(mock.calls).map(([, body]) => body)).toEqual([
      "fields name; where id = (9999999999); limit 1;",
      "fields name; where id = (9999999999,1); limit 2;",
      "fields name; where id = (2147483648); limit 1;",
      "fields name; where id = 2147483647; limit 1;",
    ]);
  });

  test("a search, or a name to look up first, goes on its own", async () => {
    const mock = mockFetch((call) => {
      if (call.url.endsWith("/companies")) return Response.json([{ id: 70, name: "Nintendo" }]);
      return Response.json([{ id: Number(call.body.match(/id = (\d+)/)?.[1]), name: "a" }]);
    });
    const igdb = testClient(mock.fetch);
    const both = <T>(find: (id: number) => PromiseLike<T>) => Promise.all([find(1), find(2)]);
    await both((id) => igdb.games.select("name").search("zelda").findById(id));
    expect(mock.calls.splice(0).map((call) => call.url.split("/").pop())).toEqual(["games", "games"]);
    await both((id) =>
      igdb.games
        .select("name")
        .where((g) => g.developedBy("Nintendo"))
        .findById(id),
    );
    const together = mock.calls.at(-1)?.body ?? "";
    expect(together.match(/\bid = \d/g)?.sort()).toEqual(["id = 1", "id = 2"]);
  });

  test("autoBatch: false, batch: false and multiquery: false send each alone", async () => {
    for (const options of [{ autoBatch: false }, { multiquery: false }]) {
      const mock = api();
      const igdb = testClient(mock.fetch, options);
      await Promise.all([igdb.games.findById(1), igdb.games.findById(2)]);
      expect(sent(mock.calls)).toEqual([
        ["games", "where id = 1; limit 1;"],
        ["games", "where id = 2; limit 1;"],
      ]);
    }
    const mock = api();
    const igdb = testClient(mock.fetch);
    await Promise.all([1, 2].map((id) => igdb.games.findById(id).execute({ batch: false })));
    expect(mock.calls).toHaveLength(2);
  });

  test("each row is cached for its own query", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    const names = igdb.games.select("name").cache(60_000);
    await Promise.all([names.findById(1), names.findById(2)]);
    expect(await Promise.all([1, 2, 3, 4].map((id) => names.findById(id)))).toEqual(
      [1, 2, 3, 4].map((id) => ({ id, name: `games ${id}` })),
    );
    // In no order: each query is hashed first, and the first hash ready leaves first.
    expect(mock.calls.map((call) => call.body.match(/\d(?=[,)])/g)?.sort())).toEqual([
      ["1", "2"],
      ["3", "4"],
    ]);
  });

  test("their ids stop at the longest body, the client's or IGDB's", async () => {
    const long = `name != "${"x".repeat(30_000)}"`;
    for (const [maxBodyBytes, where] of [
      [1_000, "rating > 90"],
      [100_000, long],
    ] as const) {
      const mock = api();
      const games = testClient(mock.fetch, { maxBodyBytes }).games.where(where);
      const found = await Promise.all(range(1001, 1500).map((id) => games.findById(id)));
      expect(found.map((game) => game?.id)).toEqual(range(1001, 1500));
      expect(mock.calls.every((call) => call.body.length <= maxBodyBytes)).toBe(true);
    }
  });

  test("a query that IGDB refuses is sent once, and fails each", async () => {
    const mock = api(() => apicalypseError(400, "Invalid Field", "Invalid field name: 'x'"));
    const igdb = testClient(mock.fetch);
    const results = await Promise.allSettled(range(1, 20).map((id) => igdb.games.findById(id).execute()));
    expect(results.every((r) => r.status === "rejected" && r.reason instanceof QueryError)).toBe(true);
    expect(mock.calls).toHaveLength(1);
  });

  test("rows too heavy together are asked for in smaller requests, each on its own", async () => {
    const tooLarge = () => apicalypseError(413, "Payload Too Large", "Response size exceeds maximum allowed");
    const byTen = [109, ...Array(9).fill(10), 1];
    for (const [answer, then] of [
      [tooLarge, [150, 50]],
      [endpointTimedOut, byTen],
    ] as const) {
      const mock = api((_, ids) => (ids.length > 160 ? answer() : undefined));
      const names = testClient(mock.fetch).games.select("name");
      const [list, ...found] = await Promise.all([
        names.findByIds(range(1, 100)),
        ...range(101, 200).map((id) => names.findById(id)),
      ]);
      expect(list.map((game) => game.id)).toEqual(range(1, 100));
      expect(found.map((game) => game?.id)).toEqual(range(101, 200));
      expect(limits(mock.calls)).toEqual([200, ...then]);
      // In one multiquery, two halves would make the same answer again.
      expect(mock.calls.every((call) => call.url.endsWith("/games"))).toBe(true);
    }
  });

  test("cards that take too long together are asked for ten at a time", async () => {
    for (const slow of [noAnswer, endpointTimedOut]) {
      const mock = api((call, ids) => (ids.length > 10 ? slow(call) : undefined));
      const names = testClient(mock.fetch, { attemptTimeoutMs: 50 }).games.select("name");
      const found = await Promise.all(range(1, 65).map((id) => names.findById(id).execute()));
      expect(found.map((game) => game?.id)).toEqual(range(1, 65));
      expect(limits(mock.calls)).toEqual([65, 10, 10, 10, 10, 10, 10, 5]);
    }
  });

  test("ten lists that take too long together are cut in halves", async () => {
    const mock = api((_, ids) => (ids.length > 15 ? endpointTimedOut() : undefined));
    const names = testClient(mock.fetch).games.select("name");
    const lists = range(0, 9).map((i) => names.findByIds(range(3 * i + 1, 3 * i + 3)).execute());
    expect((await Promise.all(lists)).flat().map((game) => game.id)).toEqual(range(1, 30));
    expect(limits(mock.calls)).toEqual([30, 15, 15]);
  });

  test("ten cards or fewer are not cut, and a list among them is, down to its rows", async () => {
    const mock = api((_, ids) => (ids.length > 1 ? endpointTimedOut() : undefined));
    const names = testClient(mock.fetch, { retryTimeoutMs: 1 }).games.select("name");
    const cards = await Promise.allSettled(range(1, 10).map((id) => names.findById(id).execute()));
    expect(cards.every((r) => r.status === "rejected" && r.reason instanceof NetworkError)).toBe(true);
    expect(limits(mock.calls.splice(0))).toEqual([10]);
    const [card, list] = await Promise.all([names.findById(1).execute(), names.findByIds([2, 3]).execute()]);
    expect([card?.id, ...list.map((game) => game.id)]).toEqual([1, 2, 3]);
    expect(limits(mock.calls)).toEqual([3, 1, 2, 1, 1]);
  });

  test("when IGDB is down, they fail together, not cut down to single rows", async () => {
    for (const down of [endpointTimedOut, noAnswer]) {
      const mock = api(down);
      const igdb = testClient(mock.fetch, { attemptTimeoutMs: 20, retryTimeoutMs: 1 });
      const names = igdb.games.select("name");
      const results = await Promise.allSettled([
        ...range(1, 60).map((id) => names.findById(id).execute()),
        names.findByIds(range(61, 200)).execute(),
      ]);
      expect(results.every((r) => r.status === "rejected" && r.reason instanceof NetworkError)).toBe(true);
      expect(mock.calls.map((call) => call.body.match(/limit \d+/)?.[0])).toEqual(["limit 200", "limit 1"]);
    }
  });

  test("they go before others as soon as one caller waits for them", async () => {
    const mock = api((call) =>
      call.url.endsWith("/genres") ? Bun.sleep(20).then(() => Response.json([{ id: 1 }])) : undefined,
    );
    // One request at a time, so that the others queue behind the first.
    const igdb = testClient(mock.fetch, {
      limiter: new LocalLimiter({ requestsPerSecond: 1000, maxConcurrent: 1 }),
    });
    const names = igdb.games.select("name");
    await Promise.all([
      igdb.genres.findById(1).execute({ priority: "background", batch: false }),
      igdb.platforms.findById(1).execute({ priority: "background", batch: false }),
      names.findById(1).execute({ priority: "background" }),
      names.findById(2).execute(),
    ]);
    expect(mock.calls.map((call) => call.url.split("/").pop())).toEqual(["genres", "games", "platforms"]);
  });

  test("an answer that is not a list is an error, which cache() does not keep", async () => {
    // A gateway answering 200 with something of its own.
    let down = true;
    const mock = api(() => (down ? Response.json({ message: "maintenance" }) : undefined));
    const names = testClient(mock.fetch).games.select("name").cache(60_000);
    const alone = names.findById(1).execute();
    await expect(alone).rejects.toThrow('Response of games is not a list of rows: {"message":"maintenance"}');
    await expect(alone).rejects.toBeInstanceOf(IGDBError);
    const both = await Promise.allSettled([names.findById(1).execute(), names.findById(2).execute()]);
    expect(both.map((r) => r.status)).toEqual(["rejected", "rejected"]);
    down = false;
    expect(await names.findById(1)).toEqual({ id: 1, name: "games 1" });
  });

  test("an outage fails each with its own error", async () => {
    const mock = api(noAnswer);
    const igdb = testClient(mock.fetch, { attemptTimeoutMs: 20, retryTimeoutMs: 1 });
    const results = await Promise.allSettled([1, 2].map((id) => igdb.games.findById(id).execute()));
    expect(results.every((r) => r.status === "rejected" && r.reason instanceof NetworkError)).toBe(true);
  });

  test("an id that nobody waits for any more is not asked again", async () => {
    const caller = new AbortController();
    const mock = api((_, ids) => {
      if (ids.length < 3) return undefined;
      caller.abort(new Error("stop"));
      return apicalypseError(400, "Refused by proxy", "limit 3 is above this proxy's maximum of 2");
    });
    const { games } = testClient(mock.fetch);
    const [first, ...others] = await Promise.allSettled([
      games.findById(1).execute({ signal: caller.signal }),
      games.findById(2),
      games.findById(3),
    ]);
    expect(first?.status === "rejected" && String(first.reason)).toBe("Error: stop");
    expect(others.map((r) => r.status === "fulfilled" && r.value?.id)).toEqual([2, 3]);
    expect(sent(mock.calls)).toEqual([
      ["games", "where id = (1,2,3); limit 3;"],
      ["games", "where id = (2,3); limit 2;"],
    ]);
  });

  test("one that stops waiting changes nothing for the others", async () => {
    const mock = api(noAnswer);
    const igdb = testClient(mock.fetch);
    const callers = [1, 2, 3].map(() => new AbortController());
    const waiting = callers.map((caller, i) =>
      igdb.games
        .findById(i + 1)
        .execute({ signal: caller.signal })
        .catch(String),
    );
    // Aborted before the query leaves: it is not asked for.
    callers[2]?.abort(new Error("stop"));
    await Bun.sleep(20);
    expect(sent(mock.calls)).toEqual([["games", "where id = (1,2); limit 2;"]]);
    callers[0]?.abort(new Error("stop"));
    expect(mock.calls[0]?.signal?.aborted).toBe(false);
    callers[1]?.abort(new Error("stop"));
    expect(mock.calls[0]?.signal?.aborted).toBe(true);
    expect(await Promise.all(waiting)).toEqual(Array(3).fill("Error: stop"));
  });
});

describe("cached queries started together", () => {
  test("wait for each other's key, and leave as one request", async () => {
    // Keys are made on other threads, which end when they can.
    const digest = crypto.subtle.digest.bind(crypto.subtle);
    let made = 0;
    const slow = spyOn(crypto.subtle, "digest").mockImplementation(async (...args) => {
      await Bun.sleep((made++ % 5) * 8);
      return digest(...args);
    });
    try {
      const mock = api();
      const igdb = testClient(mock.fetch, { batchWindowMs: 10 });
      const names = igdb.games.select("name").cache(60_000);
      const found = await Promise.all(range(1, 20).map((id) => names.findById(id)));
      expect(found.map((game) => game?.id)).toEqual(range(1, 20));
      expect(mock.calls).toHaveLength(1);
    } finally {
      slow.mockRestore();
    }
  });

  test("each batch waits for five more windows at most, and none for a key that failed", async () => {
    const batcher = new Batcher(async () => ({ data: [] }), { batchWindowMs: 1.5 });
    const timers = spyOn(globalThis, "setTimeout");
    const windows = async (id: number) => {
      timers.mockClear();
      const request = { endpoint: "games", path: "games", kind: "list", hasSearch: false } as const;
      await batcher.run({ ...request, body: `where id = ${id};`, fields: [], limit: 1 });
      return timers.mock.calls.filter(([, delay]) => delay === 1.5).length;
    };
    try {
      await batcher.hold(Promise.reject(new Error("no key"))).catch(() => {});
      expect(await windows(1)).toBe(1);
      batcher.hold(new Promise(() => {}));
      expect(await windows(2)).toBe(6);
      expect(await windows(3)).toBe(6);
    } finally {
      timers.mockRestore();
    }
  });

  test("but never for long: a key that does not come holds back no other query", async () => {
    const digest = crypto.subtle.digest.bind(crypto.subtle);
    let made = 0;
    const stuck = spyOn(crypto.subtle, "digest").mockImplementation((...args) =>
      made++ === 0 ? new Promise(() => {}) : digest(...args),
    );
    try {
      const mock = api();
      const igdb = testClient(mock.fetch);
      const names = igdb.games.select("name");
      names
        .cache(60_000)
        .findById(1)
        .execute()
        .catch(() => {});
      expect(await names.findById(2)).toEqual({ id: 2, name: "games 2" });
    } finally {
      stuck.mockRestore();
    }
  });
});
