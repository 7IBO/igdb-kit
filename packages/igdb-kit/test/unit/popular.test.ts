import { describe, expect, test } from "bun:test";
import { PopularityType, QueryError } from "../../src";
import { apicalypseError, type Call, mockFetch, testClient } from "./helpers";

// 1000 popularity rows for games 1..1000, most popular first. Games go up to 30,000: even ids are
// released (game_status = 0), one in 13 is on platform 508, one in 90 on platform 90, none on platform 999.
const rows = Array.from({ length: 1000 }, (_, i) => ({ id: i + 1, game_id: i + 1, value: 1 - i / 1000 }));
const GAMES = 30_000;

function matches(body: string, id: number): boolean {
  if (body.includes("game_status = 0") && id % 2 !== 0) return false;
  if (body.includes("platforms = (508)") && id % 13 !== 0) return false;
  if (body.includes("platforms = (90)") && id % 90 !== 0) return false;
  if (body.includes("platforms = (999)")) return false;
  return true;
}

/**
 * With `last`, the games of platform 508 have the last rows only: the first 1000 - `last` are of
 * others. A body longer than `maxBody` is refused, as by a proxy. `summary` makes the games heavier.
 */
function api({
  last,
  ranking: given = rows,
  maxBody = 32_000,
  summary,
}: {
  last?: number;
  ranking?: typeof rows;
  maxBody?: number;
  summary?: string;
} = {}) {
  const ranking =
    last === undefined ? given : given.filter((r) => r.game_id > 1000 - last || r.game_id % 13 !== 0);
  return mockFetch((call: Call) => {
    const body = call.body;
    if (body.length > maxBody) return apicalypseError(413, "Payload Too Large");
    const limit = Number(body.match(/limit (\d+);/)?.[1] ?? 10);
    const offset = Number(body.match(/offset (\d+);/)?.[1] ?? 0);
    if (call.url.endsWith("/popularity_primitives")) {
      const games = body
        .match(/game_id = \(([^)]*)\)/)?.[1]
        ?.split(",")
        .map(Number);
      const found = games ? ranking.filter((r) => games.includes(r.game_id)) : ranking;
      return Response.json(found.slice(offset, offset + limit));
    }
    const all = Array.from({ length: GAMES }, (_, i) => i + 1).filter((id) => matches(body, id));
    if (call.url.endsWith("/games/count")) return Response.json({ count: all.length });
    const ids = body
      .match(/id = \(([^)]*)\)/)?.[1]
      ?.split(",")
      .map(Number);
    // IGDB returns games in its own order, not the requested one.
    if (ids)
      return Response.json(
        all
          .filter((id) => ids.includes(id))
          .reverse()
          .map((id) => ({ id, name: `game ${id}`, ...(summary && { summary }) })),
      );
    return Response.json(all.slice(offset, offset + limit).map((id) => ({ id })));
  });
}

const popularityCalls = (calls: Call[]) => calls.filter((c) => c.body.includes("popularity_type"));

describe("popular()", () => {
  test("returns games in popularity order with their score", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    const top = await igdb.games.select("name").limit(3).popular(PopularityType.IGDBPlaying);
    expect(top).toEqual([
      { game: { id: 1, name: "game 1" }, value: 1 },
      { game: { id: 2, name: "game 2" }, value: 0.999 },
      { game: { id: 3, name: "game 3" }, value: 0.998 },
    ]);
    const primitives = mock.calls.find((c) => c.url.endsWith("/popularity_primitives"));
    expect(primitives?.body).toBe(
      "fields game_id,value; where popularity_type = 3; sort value desc; limit 13; offset 0;",
    );
  });

  test("ranks equal values by id", async () => {
    const tied = [
      { id: 1, game_id: 7, value: 0.5 },
      { id: 2, game_id: 3, value: 0.5 },
      { id: 3, game_id: 9, value: 0.4 },
    ];
    const mock = mockFetch((call: Call) =>
      call.url.endsWith("/popularity_primitives")
        ? Response.json(tied)
        : Response.json(tied.map((r) => ({ id: r.game_id }))),
    );
    const top = await testClient(mock.fetch).games.limit(3).popular(PopularityType.IGDBVisits);
    expect(top.map((t) => t.game.id)).toEqual([3, 7, 9]);
  });

  test("a where matching many games scans popularity rows until limit is reached", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    const top = await igdb.games
      .select("name")
      .where((g) => g.game_status.eq(0))
      .limit(300)
      .popular(PopularityType.IGDBVisits);
    expect(top).toHaveLength(300);
    expect(top.map((t) => t.game.id)).toEqual(Array.from({ length: 300 }, (_, i) => (i + 1) * 2));
    // 15,000 games match: the count says so, then two pages of rows.
    expect(popularityCalls(mock.calls)).toHaveLength(2);
  });

  test("the next pages are read together, eight at most", async () => {
    const ranking = Array.from({ length: 6000 }, (_, i) => ({ id: i + 1, game_id: i + 1, value: 6000 - i }));
    const mock = api({ ranking });
    const page = await testClient(mock.fetch)
      .games.where((g) => g.game_status.eq(0))
      .limit(500)
      .offset(2000)
      .popular(PopularityType.IGDBVisits);
    expect(page.map((t) => t.game.id)).toEqual(Array.from({ length: 500 }, (_, i) => 4002 + i * 2));
    // One in two matches: the first page, eight more, then the last one before maxRows.
    const read = mock.calls.map((c) => c.body.match(/sort value desc/g)?.length ?? 0).filter(Boolean);
    expect(read).toEqual([1, 8, 1]);
    expect(mock.calls).toHaveLength(6);
  });

  test("the games of the next pages come in one request, as few of them should match", async () => {
    const ranking = Array.from({ length: 6000 }, (_, i) => ({ id: i + 1, game_id: i + 1, value: 6000 - i }));
    // 3 KB a game: five lists of 500 ids would be 7.5 MB, if every game matched.
    const mock = api({ ranking, summary: "x".repeat(3000) });
    const top = await testClient(mock.fetch)
      .games.select("name", "summary")
      .where((g) => g.platforms.any(508))
      .limit(150)
      .popular(PopularityType.IGDBVisits);
    expect(top.map((t) => t.game.id)).toEqual(Array.from({ length: 150 }, (_, i) => (i + 1) * 13));
    // The first page, its games, five more pages, their games.
    expect(mock.calls.map((c) => c.body.match(/^query /gm)?.length ?? 1)).toEqual([3, 1, 5, 5]);
  });

  test("a where matching few games reads the next pages, whatever maxRows, when they should be enough", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    const top = await igdb.games
      .select("name")
      .where((g) => g.platforms.any(508))
      .limit(50)
      .popular(PopularityType.IGDBVisits, { maxRows: 500 });
    // 2,307 games match and 76 of them have a row: 38 in the first 500 rows, 38 in the next ones.
    expect(top.map((t) => t.game.id)).toEqual(Array.from({ length: 50 }, (_, i) => (i + 1) * 13));
    expect(top[0]).toEqual({ game: { id: 13, name: "game 13" }, value: 0.988 });
    // The first page with the count and first ids, its games, the second page, its games.
    expect(mock.calls).toHaveLength(4);
    expect(popularityCalls(mock.calls).map((c) => c.body.includes("game_id = ("))).toEqual([false, false]);
  });

  test("and their own rows when they are not", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    const top = await igdb.games
      .select("name")
      .where((g) => g.platforms.any(508))
      .limit(100)
      .popular(PopularityType.IGDBVisits, { maxRows: 500 });
    // The ranking ends after 76 of them.
    expect(top.map((t) => t.game.id)).toEqual(Array.from({ length: 76 }, (_, i) => (i + 1) * 13));

    // 40 rows of the games of platform 508 are far down the ranking of another type.
    const deep = api({ last: 400 });
    const found = await testClient(deep.fetch)
      .games.select("name")
      .where((g) => g.platforms.any(508))
      .limit(20)
      .popular(PopularityType.IGDBVisits, { maxRows: 500 });
    expect(found).toHaveLength(20);
    const own = deep.calls.flatMap((c) => c.body.split("\n")).filter((b) => b.includes("game_id = ("));
    expect(own).toHaveLength(5); // one list of 500 ids per block
    expect(own.every((b) => b.includes("limit 20;"))).toBe(true);
  });

  test("and their own rows when the next pages did not hold what the first one promised", async () => {
    // 38 games of platform 508 in the first 500 rows, then none before the 5,000th.
    const ids = Array.from({ length: 30_000 }, (_, i) => i + 1);
    const first = ids.slice(0, 500);
    const others = ids.slice(500, 9000).filter((id) => id % 13 !== 0);
    const last = ids.slice(500, 9000).filter((id) => id % 13 === 0);
    const ranking = [...first, ...others, ...last].map((game_id, i) => ({
      id: i + 1,
      game_id,
      value: 10_000 - i,
    }));
    const mock = api({ ranking });
    const top = await testClient(mock.fetch)
      .games.where((g) => g.platforms.any(508))
      .limit(50)
      .popular(PopularityType.IGDBVisits);
    expect(top.map((t) => t.game.id)).toEqual(Array.from({ length: 50 }, (_, i) => (i + 1) * 13));
    // Two pages with their games, then the other ids of the matches, their rows, the games not read yet.
    expect(mock.calls).toHaveLength(7);
  });

  test("500 matches at most are ranked from their own rows, in two requests", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    const top = await igdb.games
      .select("name")
      .where((g) => g.platforms.any(90))
      .popular(PopularityType.IGDBVisits);
    // 333 games match and 11 have a row, 5 of them in the first 500.
    expect(top.map((t) => t.game.id)).toEqual(Array.from({ length: 10 }, (_, i) => (i + 1) * 90));
    // The first page with the count and the ids, then the rows and the games of these ids.
    expect(mock.calls).toHaveLength(2);
    expect(mock.calls[1]?.body).toContain("fields name; where (platforms = (90)) & (id = (90,180,");
  });

  test("heavy games are read once they are ranked", async () => {
    const mock = api();
    const top = await testClient(mock.fetch)
      .games.select("*", "cover.*", "screenshots.*", "videos.*")
      .where((g) => g.game_status.eq(0))
      .limit(5)
      .popular(PopularityType.IGDBVisits);
    expect(top.map((t) => t.game.id)).toEqual([2, 4, 6, 8, 10]);
    // The first page, which of its games match, then the five games of the page.
    expect(mock.calls).toHaveLength(3);
    expect(mock.calls[1]?.body).toStartWith("fields id; where (game_status = 0) & (id = (1,2,3,");
    expect(mock.calls[2]?.body).toBe(
      "fields *,cover.*,screenshots.*,videos.*; where (game_status = 0) & (id = (2,4,6,8,10)); limit 5;",
    );
  });

  test("ids too long for one request are asked again in halves, for heavy games too", async () => {
    for (const fields of [["name"], ["*", "cover.*", "screenshots.*", "videos.*"]] as const) {
      const mock = api({ maxBody: 1_500 });
      const top = await testClient(mock.fetch)
        .games.select(...fields)
        .where((g) => g.game_status.eq(0))
        .limit(3)
        .popular(PopularityType.IGDBVisits);
      expect(top.map((t) => t.game.id)).toEqual([2, 4, 6]);
      expect(mock.calls.filter((call) => call.body.length > 1_500)).toHaveLength(1);
    }
  });

  test("heavy games before the page are only counted", async () => {
    const mock = api();
    const top = await testClient(mock.fetch)
      .games.select("*", "cover.*", "screenshots.*", "videos.*")
      .limit(2)
      .offset(100)
      .popular(PopularityType.IGDBVisits);
    expect(top.map((t) => t.game.id)).toEqual([101, 102]);
    expect(mock.calls).toHaveLength(3);
    expect(mock.calls[1]?.body).toStartWith("fields id; where id = (1,2,3,");
    expect(mock.calls[2]?.body).toEndWith("where id = (101,102); limit 2;");
  });

  test("the few games before the page are read with it, in one request, heavy or not", async () => {
    for (const fields of [["name"], ["*", "cover.*", "screenshots.*", "videos.*"]] as const) {
      const mock = api();
      const second = await testClient(mock.fetch)
        .games.select(...fields)
        .limit(10)
        .offset(10)
        .popular(PopularityType.IGDBVisits);
      expect(second.map((t) => t.game.id)).toEqual(Array.from({ length: 10 }, (_, i) => 11 + i));
      expect(mock.calls).toHaveLength(2);
    }
  });

  test("a game with two rows is ranked once, by its best", async () => {
    const twice = [4, 2, 4, 6].map((game_id, i) => ({ id: i + 1, game_id, value: 1 - i / 10 }));
    for (const where of ["game_status = 0", undefined]) {
      const games = testClient(api({ ranking: twice }).fetch).games;
      const top = await (where ? games.where(where) : games).popular(PopularityType.IGDBVisits);
      expect(top.map((t) => [t.game.id, t.value])).toEqual([
        [4, 1],
        [2, 0.9],
        [6, 0.7],
      ]);
    }
  });

  test("cache() keeps the whole answer", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    const query = igdb.games
      .select("name")
      .where((g) => g.platforms.any(90))
      .cache(60_000);
    const first = await query.popular(PopularityType.IGDBVisits);
    const calls = mock.calls.length;
    expect(await query.popular(PopularityType.IGDBVisits)).toEqual(first);
    expect(mock.calls).toHaveLength(calls);
  });

  test("a where whose first page is enough, or that matches nothing, reads nothing more", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    const top = await igdb.games.where((g) => g.platforms.any(508)).popular(PopularityType.IGDBVisits);
    expect(top.map((t) => t.game.id)).toEqual(Array.from({ length: 10 }, (_, i) => (i + 1) * 13));
    // The first page with the count and first ids, then its games.
    expect(mock.calls).toHaveLength(2);
    expect(mock.calls[0]?.body.split("\n")).toHaveLength(3);

    const none = api();
    const empty = testClient(none.fetch).games.where((g) => g.platforms.any(999));
    expect(await empty.popular(PopularityType.IGDBVisits)).toEqual([]);
    expect(none.calls).toHaveLength(1);
  });

  test("stops at maxRows and at the end of the table", async () => {
    const igdb = testClient(api().fetch);
    const filtered = igdb.games.where((g) => g.game_status.eq(0)).limit(500);
    expect(await filtered.popular(PopularityType.IGDBVisits, { maxRows: 500 })).toHaveLength(250);
    expect(await filtered.popular(PopularityType.IGDBVisits, { maxRows: 10_000 })).toHaveLength(500);
  });

  test("incomplete: throw says when maxRows rows did not hold the page", async () => {
    const igdb = testClient(api().fetch);
    const filtered = igdb.games.where((g) => g.game_status.eq(0)).limit(500);
    await expect(
      filtered.popular(PopularityType.IGDBVisits, { maxRows: 500, incomplete: "throw" }).execute(),
    ).rejects.toThrow(
      "popular() read 500 popularity rows and found 250 of the 500 games the page needs, among 15000 games matching the where: raise maxRows or narrow the where",
    );
    const full = filtered.popular(PopularityType.IGDBVisits, { maxRows: 10_000, incomplete: "throw" });
    expect(await full).toHaveLength(500);
    // The end of the rows is not a cut: fewer games match, and that is the whole list.
    const end = filtered
      .offset(100)
      .popular(PopularityType.IGDBVisits, { maxRows: 10_000, incomplete: "throw" });
    expect(await end).toHaveLength(400);
  });

  test("a deep page reads the rows up to it, whatever maxRows", async () => {
    const igdb = testClient(api().fetch);
    const page = await igdb.games.limit(20).offset(500).popular(PopularityType.IGDBVisits, { maxRows: 500 });
    expect(page.map((t) => t.game.id)).toEqual(Array.from({ length: 20 }, (_, i) => i + 501));
  });

  test("the query's limit and offset page the ranking", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    const second = await igdb.games.select("name").limit(3).offset(2).popular(PopularityType.IGDBVisits);
    expect(second.map((t) => t.game.id)).toEqual([3, 4, 5]);
    // The games before the page are ranked too.
    expect(mock.calls[0]?.body).toBe(
      "fields game_id,value; where popularity_type = 1; sort value desc; limit 15; offset 0;",
    );
    expect(await igdb.games.popular(PopularityType.IGDBVisits)).toHaveLength(10);

    const none = api();
    expect(await testClient(none.fetch).games.limit(0).popular(PopularityType.IGDBVisits)).toEqual([]);
    expect(none.calls).toHaveLength(0);
  });

  test("an offset pages the exact ranking of few games", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    const page = await igdb.games
      .where((g) => g.platforms.any(508))
      .limit(10)
      .offset(40)
      .popular(PopularityType.IGDBVisits, { maxRows: 500 });
    expect(page.map((t) => t.game.id)).toEqual(Array.from({ length: 10 }, (_, i) => (i + 41) * 13));
    const own = mock.calls.flatMap((c) => c.body.split("\n")).filter((b) => b.includes("game_id = ("));
    expect(own.every((b) => b.includes("limit 50;"))).toBe(true);
  });

  test("validates its input", async () => {
    const igdb = testClient(api().fetch);
    await expect(
      igdb.games.sort("rating", "desc").popular(PopularityType.IGDBVisits).execute(),
    ).rejects.toThrow(/remove sort\(\)/);
    await expect(igdb.games.search("zelda").popular(PopularityType.IGDBVisits).execute()).rejects.toThrow(
      /search/,
    );
    await expect(igdb.games.popular(PopularityType.IGDBVisits, { maxRows: 0 }).execute()).rejects.toThrow(
      /maxRows/,
    );
    await expect(
      igdb.games.popular(PopularityType.IGDBVisits, { maxRows: Number.POSITIVE_INFINITY }).execute(),
    ).rejects.toThrow(/maxRows/);
    await expect(
      // @ts-expect-error "partial" or "throw"
      igdb.games.popular(PopularityType.IGDBVisits, { incomplete: "error" }).execute(),
    ).rejects.toThrow(QueryError);
    // @ts-expect-error only on games
    expect(igdb.platforms.popular).toBeUndefined();
  });
});
