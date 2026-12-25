import { describe, expect, spyOn, test } from "bun:test";
import { NetworkError, NotFoundError, QueryError } from "../../src";
import { apicalypseError, type Call, mockFetch, noAnswer, testClient } from "./helpers";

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
    ]);
    expect(mock.calls).toHaveLength(1);
    const queries = mock.calls[0]?.body.split("\n").map((line) => line.match(/\{ (.*) \}/)?.[1]);
    expect(queries?.sort()).toEqual([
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
    expect(mock.calls.splice(0).at(-1)?.body).toMatch(/id = 1\).*\n.*id = 2\)/);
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
    expect(sent(mock.calls)).toEqual([
      ["games", "fields name; where id = (1,2); limit 2;"],
      ["games", "fields name; where id = (3,4); limit 2;"],
    ]);
  });

  test("a query that IGDB refuses is sent once, and fails each", async () => {
    const mock = api(() => apicalypseError(400, "Invalid Field", "Invalid field name: 'x'"));
    const igdb = testClient(mock.fetch);
    const results = await Promise.allSettled(range(1, 20).map((id) => igdb.games.findById(id).execute()));
    expect(results.every((r) => r.status === "rejected" && r.reason instanceof QueryError)).toBe(true);
    expect(mock.calls).toHaveLength(1);
  });

  test("rows too heavy together are asked for in halves", async () => {
    const tooLarge = () => apicalypseError(413, "Payload Too Large", "Response size exceeds maximum allowed");
    const timedOut = () => Response.json({ message: "Endpoint request timed out" }, { status: 504 });
    for (const answer of [tooLarge, timedOut]) {
      const mock = api((_, ids) => (ids.length > 2 ? answer() : undefined));
      const names = testClient(mock.fetch).games.select("name");
      const [list, ...found] = await Promise.all([
        names.findByIds([1, 2, 3, 4]),
        ...range(5, 10).map((id) => names.findById(id)),
      ]);
      expect(list.map((game) => game.id)).toEqual([1, 2, 3, 4]);
      expect(found.map((game) => game?.id)).toEqual(range(5, 10));
    }
  });

  test("an outage fails each with its own error", async () => {
    const mock = api(noAnswer);
    const igdb = testClient(mock.fetch, { attemptTimeoutMs: 20, retryTimeoutMs: 1 });
    const results = await Promise.allSettled([1, 2].map((id) => igdb.games.findById(id).execute()));
    expect(results.every((r) => r.status === "rejected" && r.reason instanceof NetworkError)).toBe(true);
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
