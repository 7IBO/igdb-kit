import { describe, expect, test } from "bun:test";
import { memoryCache } from "../../src";
import { cacheKey, serializeResponse } from "../../src/cache";
import { igdbProxy } from "../../src/proxy";
import { mockFetch, testClient } from "./helpers";

const NAMED = {
  id: 1121,
  game_type: { id: 0, type: "Main Game" },
  cover: { id: 125924, url: "//images.igdb.com/co2p4s.jpg" },
  platforms: [
    { id: 6, name: "PC (Microsoft Windows)" },
    { id: 48, name: "PlayStation 4" },
  ],
};

/** Watch Dogs as IGDB answers for its ids, in a request that also reads the fields of these relations. */
const BESIDE = {
  id: 1121,
  game_type: { id: 0 },
  cover: { id: 125924 },
  platforms: [{ id: 6 }, { id: 48 }],
};

const igdbOf = (answer: (body: string) => unknown) => {
  const mock = mockFetch((call) => Response.json(answer(call.body)));
  return { igdb: testClient(mock.fetch), calls: mock.calls };
};

describe("a relation asked for as ids", () => {
  test("gives ids, whatever the other queries of the multiquery read of the same game", async () => {
    const { igdb, calls } = igdbOf((body) => [body.includes("platforms.name") ? NAMED : BESIDE]);
    const game = igdb.games.where((g) => g.id.eq(1121));
    const [named, ids, first] = await Promise.all([
      game.select("game_type.type", "cover.url", "platforms.name"),
      game.select("game_type", "cover", "platforms"),
      game.select("platforms", "cover", "game_type").first(),
    ]);
    expect(calls).toHaveLength(1);
    expect<unknown>(named).toEqual([NAMED]);
    const asked = { id: 1121, game_type: 0, cover: 125924, platforms: [6, 48] };
    expect<unknown>(ids).toEqual([asked]);
    expect<unknown>(first).toEqual(asked);
  });

  test("gives ids in a query that reads its fields through another path", async () => {
    const pc = { id: 6, name: "PC (Microsoft Windows)" };
    const { igdb } = igdbOf((body) =>
      body.includes("dlcs.platforms.name")
        ? [{ id: 1942, platforms: [{ id: 6 }], dlcs: [{ id: 13166, platforms: [pc] }] }]
        : [{ id: 1942, platforms: [pc], dlcs: [{ id: 13166, platforms: [{ id: 6 }] }, { id: 13167 }] }],
    );
    const witcher = igdb.games.where((g) => g.id.eq(1942));
    expect<unknown>(await witcher.select("platforms", "dlcs.platforms.name")).toEqual([
      { id: 1942, platforms: [6], dlcs: [{ id: 13166, platforms: [pc] }] },
    ]);
    expect<unknown>(await witcher.select("platforms.name", "dlcs.platforms")).toEqual([
      { id: 1942, platforms: [pc], dlcs: [{ id: 13166, platforms: [6] }, { id: 13167 }] },
    ]);
  });

  test("is every one that * brings, but those whose fields are asked for beside it", async () => {
    const companies = [{ id: 35923, developer: true, company: { id: 38 }, game: { id: 1121 } }];
    const { igdb } = igdbOf(() => [{ ...BESIDE, tags: [1, 268435460], involved_companies: companies }]);
    expect<unknown>(await igdb.games.select("*", "involved_companies.*", "cover.url")).toEqual([
      {
        id: 1121,
        game_type: 0,
        cover: { id: 125924 },
        platforms: [6, 48],
        tags: [1, 268435460],
        involved_companies: [{ id: 35923, developer: true, company: 38, game: 1121 }],
      },
    ]);
  });

  test("gives ids in every row and by every method, with each path asked for in a relation", async () => {
    const pc = { id: 6, name: "PC (Microsoft Windows)" };
    const rows = (cover: unknown, inside: unknown) =>
      [1942, 1121].map((id) => ({ id, cover, dlcs: [{ id: 13166, cover: inside, platforms: [pc] }] }));
    const mock = mockFetch((call) =>
      Response.json(
        call.url.endsWith("/companies") ? [{ id: 908, name: "CD Projekt RED" }] : rows({ id: 5 }, { id: 7 }),
        { headers: { "x-count": "2" } },
      ),
    );
    const { games } = testClient(mock.fetch);
    const query = games.select("cover", "dlcs.cover", "dlcs.platforms.name");
    const asked = rows(5, 7);
    expect<unknown>(await query).toEqual(asked);
    expect<unknown>(await games.select("dlcs.platforms.name", "dlcs.cover", "cover")).toEqual(asked);
    expect<unknown>(await query.findByIds([1942, 1121])).toEqual(asked);
    expect<unknown>((await query.withCount()).data).toEqual(asked);
    expect<unknown>(await query.search("witcher")).toEqual(asked);
    expect<unknown>(await query.where((g) => g.developedBy("CD Projekt RED"))).toEqual(asked);
  });

  test("gives ids to who reads the cache as it is, a proxy for example", async () => {
    const mock = mockFetch((call) => Response.json([call.body.includes("platforms.name") ? NAMED : BESIDE]));
    const igdb = testClient(mock.fetch, { cacheTtlMs: 60_000, batchWindowMs: 50 });
    const game = igdb.games.where((g) => g.id.eq(1121));
    const ids = game.select("platforms", "cover", "game_type");
    await Promise.all([game.select("platforms.name"), ids]);
    const { body } = ids.toRequest();
    const answer = await igdbProxy({ igdb, cacheTtlMs: 60_000 })(
      new Request("https://app.example/api/igdb/games", { method: "POST", body }),
    );
    expect(await answer.json()).toEqual([{ id: 1121, game_type: 0, cover: 125924, platforms: [6, 48] }]);
    expect(mock.calls).toHaveLength(1);
  });

  test("gives ids from a cache where another version of igdb-kit wrote the answer as it came", async () => {
    const mock = mockFetch(() => Response.json([]));
    const cache = memoryCache();
    const query = testClient(mock.fetch, { cache }).games.select("platforms").limit(1).cache();
    const key = await cacheKey("games", query.toRequest().body);
    await cache.set(key, serializeResponse({ data: [{ id: 1121, platforms: [{ id: 6 }] }] }), 60_000);
    expect(await query).toEqual([{ id: 1121, platforms: [6] }]);
    expect(mock.calls).toHaveLength(0);
  });

  test("stays as it came when it holds none, and in the answer of raw()", async () => {
    const odd = [
      null,
      { id: 1, cover: null, platforms: [], genres: [12, null], collections: [{ name: "?" }] },
    ];
    const { igdb } = igdbOf((body) => (body.includes("raw") ? [BESIDE] : odd));
    expect<unknown>(await igdb.games.select("*")).toEqual(odd);
    expect<unknown>(await igdb.games.select("cover.url")).toEqual(odd);
    expect(await igdb.raw<unknown>("games", "raw")).toEqual([BESIDE]);
  });
});
