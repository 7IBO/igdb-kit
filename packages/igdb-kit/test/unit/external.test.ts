import { describe, expect, test } from "bun:test";
import { ExternalGameSource } from "../../src";
import { mockFetch, testClient } from "./helpers";

// Steam app id "1000" + n belongs to game n; app "1001" has two rows (two platforms), and app "1007"
// belongs to a game that IGDB deleted.
function api() {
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
  });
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
    await games
      .where((g) => g.genres.slug.eq("shooter"))
      .findByExternalIds(ExternalGameSource.Steam, ["1001", "1002"]);
    expect(mock.calls.map((call) => call.body)).toEqual([
      'fields uid,game,id; where ((external_game_source = 1) & (uid = ("1001","1002"))) & (id > -1); sort id asc; limit 500;',
      'where (genres.slug = "shooter") & (id = (1,2)); limit 2;',
    ]);
  });

  test("splits long id lists, sent together", async () => {
    const mock = api();
    const igdb = testClient(mock.fetch);
    const uids = Array.from({ length: 1000 }, (_, i) => String(1001 + i));
    const games = await igdb.games.select("name").findByExternalIds(ExternalGameSource.Steam, uids);
    expect(games.size).toBe(999);
    const lookups = mock.calls.flatMap((c) => [...c.body.matchAll(/uid = \(/g)]);
    expect(lookups).toHaveLength(10);
    expect(mock.calls).toHaveLength(1);
  });
});
