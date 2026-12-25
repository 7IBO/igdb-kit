import { describe, expect, test } from "bun:test";
import { ExternalGameSource, type GamesQuery, type IGDBClient } from "../../src";
import { type Call, endpointTimedOut, mockFetch, relationalFake, testClient } from "./helpers";

// Steam app id "1000" + n belongs to game n; app "1001" has two rows (two platforms), and app "1007"
// belongs to a game that IGDB deleted.
function api(onMultiquery?: (call: Call) => Response | undefined) {
  const game = (id: number) => (id === 7 ? undefined : { id, name: `game ${id}` });
  return mockFetch((call) => {
    if (call.url.endsWith("/external_games")) {
      const uids = [...(call.body.match(/uid = \(([^)]*)\)/)?.[1] ?? "").matchAll(/"([^"]*)"/g)].map(
        (m) => m[1],
      );
      const rows = uids
        .filter((uid) => uid !== "999")
        .flatMap((uid) => {
          const id = Number(uid) - 1000;
          const row = { id: id * 10, uid, game: call.body.includes("game.") ? game(id) : id };
          return uid === "1001" ? [row, { ...row, id: row.id + 1 }] : [row];
        });
      return Response.json(rows);
    }
    const ids = (call.body.match(/id = \(([^)]*)\)/)?.[1] ?? "").split(",").map(Number);
    return Response.json(ids.flatMap((id) => game(id) ?? []));
  }, onMultiquery);
}

describe("findByExternalIds()", () => {
  test("maps each known store id to its game, in one request", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    const games = await igdb.games
      .select("name")
      .findByExternalIds(ExternalGameSource.Steam, ["1001", 1002, "999", "1007"]);
    expect([...games]).toEqual([
      ["1001", { id: 1, name: "game 1" }],
      ["1002", { id: 2, name: "game 2" }],
    ]);
    expect(mock.calls.map((call) => call.body)).toEqual([
      'fields uid,game.name,id; where ((external_game_source = 1) & (uid = ("1001","1002","999","1007"))) & (id > -1); sort id asc; limit 500;',
    ]);
  });

  test("the where holds for the games, asked of each product or of the games themselves", async () => {
    const mock = api();
    const games = testClient(mock.fetch).games;
    await games.where((g) => g.rating.gte(90)).findByExternalIds(ExternalGameSource.Steam, ["1001"]);
    expect(mock.calls.splice(0).map((call) => call.body)).toEqual([
      'fields uid,game.id,id; where (((external_game_source = 1) & (game.rating >= 90)) & (uid = ("1001"))) & (id > -1); sort id asc; limit 500;',
    ]);
    // Two relations away, IGDB finds nothing from a product.
    await games
      .where((g) => g.involved_companies.company.country.eq(840))
      .findByExternalIds(ExternalGameSource.Steam, ["1001", "1002"]);
    expect(mock.calls.map((call) => call.body)).toEqual([
      'fields uid,game,id; where ((external_game_source = 1) & (uid = ("1001","1002"))) & (id > -1); sort id asc; limit 500;',
      "where (involved_companies.company.country = 840) & (id = (1,2)); limit 2;",
    ]);
  });

  test("a product with several games gives the first that passes the where, however they are read", async () => {
    const tables = {
      external_games: [
        { id: 10, external_game_source: 1, uid: "1001", game: 1 },
        { id: 11, external_game_source: 1, uid: "1001", game: 2 },
        { id: 12, external_game_source: 1, uid: "1001", game: 3 },
        { id: 13, external_game_source: 1, uid: "1002", game: 1 },
      ],
      games: [
        { id: 1, name: "a mod", game_type: 5, parent_game: 8, genres: [9] },
        { id: 2, name: "a game", game_type: 0, parent_game: 9, genres: [5] },
        { id: 3, name: "another", game_type: 0, parent_game: 9, genres: [5] },
        { id: 8, name: "a parent", genres: [9] },
        { id: 9, name: "another parent", genres: [5] },
      ],
      genres: [
        { id: 5, slug: "shooter", name: "Shooter" },
        { id: 9, slug: "sport", name: "Sport" },
      ],
    };
    const ask = async (games: (games: IGDBClient["games"]) => GamesQuery<{ id: number; name?: string }>) => {
      const mock = relationalFake(tables);
      const query = games(testClient(mock.fetch).games);
      const found = await query.findByExternalIds(ExternalGameSource.Steam, ["1001", "1002"]);
      expect([...found]).toEqual([["1001", { id: 2, name: "a game" }]]);
      return mock.calls.map((call) => call.body);
    };
    expect(await ask((games) => games.select("name").where((g) => g.game_type.eq(0)))).toHaveLength(1);
    expect(await ask((games) => games.select("name").where((g) => g.genres.slug.in("shooter")))).toHaveLength(
      1,
    );
    expect(
      await ask((games) => games.select("name").where((g) => g.parent_game.genres.slug.in("shooter"))),
    ).toHaveLength(2);
    // A name is turned into its id first.
    const named = await ask((games) => games.select("name").where((g) => g.genres.named("shooter")));
    expect(named).toHaveLength(2);
    expect(named[1]).toContain("(game.genres = (5))");
    // The games are read apart: only those that pass, since the products are filtered too.
    const [products, games] = await ask((games) =>
      games
        .select("name", "summary")
        .exclude("summary")
        .where((g) => g.game_type.eq(0)),
    );
    expect(products).toStartWith(
      "fields uid,game,id; where (((external_game_source = 1) & (game.game_type = 0)) &",
    );
    expect(games).toContain("id = (2,3)");
  });

  test("no id is no game, asked of nobody", async () => {
    const mock = api();
    const games = testClient(mock.fetch).games.where((g) => g.publishedBy("Nintendo"));
    expect((await games.findByExternalIds(ExternalGameSource.Steam, [])).size).toBe(0);
    await expect(games.findByExternalIds(-1, []).execute()).rejects.toThrow("Invalid id: -1");
    expect(mock.calls).toEqual([]);
  });

  test("cache() finds the same question again, whichever part of the products came first", async () => {
    const { fetch, calls } = api();
    let sent = 0;
    // The first request comes back last.
    const late = (async (...args: Parameters<typeof fetch>) => {
      const answer = await fetch(...args);
      if (!String(args[0]).includes("twitch") && sent++ === 0) await Bun.sleep(20);
      return answer;
    }) as typeof fetch;
    const games = testClient(late, { autoBatch: false })
      .games.select("name", "summary")
      .exclude("summary")
      .cache(60_000);
    const uids = Array.from({ length: 200 }, (_, i) => String(1100 + i));
    const first = await games.findByExternalIds(ExternalGameSource.Steam, uids);
    expect([...first.keys()]).toEqual(uids);
    expect(calls).toHaveLength(3);
    expect(await games.findByExternalIds(ExternalGameSource.Steam, uids)).toEqual(first);
    expect(calls).toHaveLength(3);
  });

  test("splits long id lists, sent together", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    const uids = Array.from({ length: 1000 }, (_, i) => String(1001 + i));
    // Two kilobytes a product before any answer: ten full pages would not fit in one request.
    const games = await igdb.games
      .select("name", "cover.image_id", "platforms.name")
      .findByExternalIds(ExternalGameSource.Steam, uids);
    expect(games.size).toBe(999);
    const lookups = mock.calls.flatMap((c) => [...c.body.matchAll(/uid = \(/g)]);
    expect(lookups).toHaveLength(10);
    expect(mock.calls).toHaveLength(1);
  });

  test("lists that take too long together are asked for one by one", async () => {
    const mock = api(endpointTimedOut);
    const uids = Array.from({ length: 300 }, (_, i) => String(1001 + i));
    const games = await testClient(mock.fetch)
      .games.select("name")
      .findByExternalIds(ExternalGameSource.Steam, uids);
    expect(games.size).toBe(299);
    expect(mock.calls.map((call) => call.body.match(/limit \d+/)?.[0] ?? "together")).toEqual([
      "limit 500", // three times, in a multiquery
      "limit 1",
      "limit 250",
      "limit 250",
      "limit 250",
    ]);
  });
});
