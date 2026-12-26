import { describe, expect, test } from "bun:test";
import {
  createIGDB,
  ExternalGameSource,
  LocalLimiter,
  type NotFoundError,
  PopularityType,
  QueryError,
} from "../../src";
import { Batcher } from "../../src/batch/batcher";
import { igdbProxy } from "../../src/proxy";
import { type QueryRequest, rowsFrom } from "../../src/query/query";
import { relationalFake, testClient } from "./helpers";

/** Rows 1 to `count`. */
const rows = <T extends object>(count: number, row: (id: number) => T) =>
  Array.from({ length: count }, (_, i) => ({ id: i + 1, ...row(i + 1) }));

const GAMES = 130;
const ids = Array.from({ length: GAMES }, (_, i) => i + 1);
const tables = {
  games: rows(GAMES, (id) => ({
    name: `Game ${id}`,
    slug: `game-${id}`,
    game_type: 0,
    total_rating_count: GAMES - id,
    genres: [(id % 2) + 1],
    platforms: [id],
    involved_companies: [id],
  })),
  platforms: rows(140, (id) => ({ name: `Platform ${id}`, abbreviation: `P${id}` })),
  genres: rows(2, (id) => ({ name: id === 1 ? "Puzzle" : "Racing" })),
  companies: rows(120, (id) => ({
    name: id === 90 ? "Nintendo" : `Studio ${id}`,
    developed: [id],
    country: 392,
  })),
  involved_companies: rows(GAMES, (id) => ({ company: id, developer: true })),
  covers: rows(GAMES, (id) => ({ game: id, image_id: `co${id}` })),
  artworks: rows(120, (id) => ({ game: 5, image_id: `ar${id}` })),
  external_games: rows(GAMES, (id) => ({ uid: `${id}`, game: id, external_game_source: 1 })),
  popularity_primitives: rows(GAMES, (id) => ({ game_id: id, popularity_type: 1, value: 1000 - id })),
  release_dates: rows(GAMES, (id) => ({
    game: id,
    date: Date.UTC(2026, 0, 1) / 1000 + id,
    date_format: 0,
    platform: 6,
  })),
  search: rows(GAMES, (id) => ({ name: `Quest ${id}`, game: id })),
  alternative_names: rows(110, (id) => ({ name: `Other title ${id}`, game: id })),
  game_localizations: [],
  reports: [],
  report_sources: [],
};

/** A browser's client whose proxy accepts `maxLimit` rows, the bodies it sent and those refused. */
function through(maxLimit: number, answered = () => {}) {
  const handler = igdbProxy({ igdb: testClient(relationalFake(tables).fetch), maxLimit });
  const sent: string[] = [];
  const refused: string[] = [];
  const igdb = createIGDB({
    proxyUrl: "https://app.example/api/igdb",
    limiter: new LocalLimiter({ requestsPerSecond: 1000, maxConcurrent: 1000, rateLimitPauseMs: 1 }),
    batchWindowMs: 20,
    fetch: (async (input: string, init: RequestInit) => {
      const answer = await handler(new Request(input, init));
      const accepted = answer.status !== 400;
      (accepted ? sent : refused).push(String(init.body));
      if (accepted) answered();
      return answer;
    }) as typeof fetch,
  });
  return { igdb, sent, refused };
}
type Browser = ReturnType<typeof through>["igdb"];

const all = async <T>(pages: AsyncIterable<T>) => {
  const read: T[] = [];
  for await (const page of pages) read.push(page);
  return read;
};

const METHODS: Record<string, (igdb: Browser) => PromiseLike<unknown>> = {
  "findByIds()": (igdb) => igdb.games.select("name").findByIds([...ids].reverse()),
  "findById() many times": (igdb) => Promise.all(ids.map((id) => igdb.games.select("name").findById(id))),
  "iterate()": (igdb) => all(igdb.games.select("name").iterate()),
  "sync()": async (igdb) => (await all(igdb.games.select("name").sync())).flat(),
  "sync() of some ids": async (igdb) => (await all(igdb.games.select("name").sync({ ids }))).flat(),
  "findByGames()": (igdb) => igdb.covers.select("image_id").findByGames(ids),
  "findByGames() of one game": (igdb) => igdb.artworks.select("image_id").findByGames([5]),
  "findBy()": (igdb) => igdb.artworks.select("image_id").sort("image_id", "desc").findBy("game", [5, 6]),
  "a name in a table read whole": (igdb) =>
    igdb.games.where((g) => g.platforms.named("Platform 128", "p129")).limit(5),
  "a name in a large table": (igdb) => igdb.games.where((g) => g.developedBy("nintendo")).limit(5),
  "the names near a wrong one": (igdb) =>
    igdb.games
      .where((g) => g.platforms.named("Platfrom 133"))
      .execute()
      .catch((error: unknown) => (error as NotFoundError).suggestions),
  "expand()": async (igdb) => {
    const games = await igdb.games.select("platforms").sort("id", "desc").limit(5);
    return igdb.expand(games, "platforms", igdb.platforms.select("name"));
  },
  "popular()": (igdb) => igdb.games.select("name").limit(80).offset(40).popular(PopularityType.IGDBVisits),
  "popular() with a filter": (igdb) =>
    igdb.games
      .select("name")
      .where((g) => g.genres.any(2))
      .limit(60)
      .popular(PopularityType.IGDBVisits),
  "weightedPopular()": (igdb) => igdb.games.select("name").limit(5).weightedPopular({ 1: 1 }),
  "popularitySnapshot()": (igdb) => all(igdb.popularitySnapshot({ types: 1 })),
  "releases()": (igdb) => igdb.games.select("name").releases({ from: "2026-01-01", to: "2026-02-01" }),
  "releases() with its games apart": (igdb) =>
    igdb.games.select("*").exclude("summary").releases({ from: "2026-01-01", to: "2026-02-01" }),
  "releases() of games two relations away": (igdb) =>
    igdb.games
      .select("name")
      .where((g) => g.involved_companies.company.country.eq(392))
      .releases({ from: "2026-01-01", to: "2026-02-01" }),
  "searchAll()": (igdb) => igdb.searchAll("game", { limit: 60, kinds: ["game"] }),
  "searchAll() by other titles": (igdb) => igdb.searchAll("other title", { limit: 60, kinds: ["game"] }),
  "searchAll() by IGDB's index": (igdb) => igdb.searchAll("quest 1", { limit: 60, kinds: ["game"] }),
  "match()": (igdb) => igdb.games.select("name").match({ name: "Game 77" }),
  "findByExternalIds()": (igdb) =>
    igdb.games.select("name").findByExternalIds(ExternalGameSource.Steam, ids.map(String)),
  "removed()": (igdb) => igdb.games.removed([...ids, 9999]),
  "a view": (igdb) =>
    igdb
      .defineView("games", { select: ["name"], with: { pictures: igdb.artworks.select("image_id") } })
      .findByIds(ids),
};

describe("a proxy that accepts fewer rows at a time than IGDB", () => {
  test.each(Object.keys(METHODS))("%s gives the same answer", async (name) => {
    const ask = METHODS[name] as (igdb: Browser) => PromiseLike<unknown>;
    const whole = await ask(through(500).igdb);
    expect(JSON.stringify(whole instanceof Map ? [...whole] : whole).length).toBeGreaterThan(10);

    const { igdb, sent, refused } = through(20);
    // It learns what the proxy accepts from its first refusal, and never asks for more again.
    await igdb.games.findByIds(ids);
    expect(refused).toHaveLength(1);
    expect(await ask(igdb)).toEqual(whole as object);
    expect(refused).toHaveLength(1);
    const limits = sent.flatMap((body) => [...body.matchAll(/limit (\d+);/g)].map((m) => Number(m[1])));
    expect(Math.max(...limits)).toBeLessThanOrEqual(20);
  });

  test("the first refusal costs one request, whoever asks", async () => {
    for (const name of [
      "iterate()",
      "findById() many times",
      "a name in a table read whole",
      "popular() with a filter",
      "releases() with its games apart",
      "a view",
    ]) {
      const ask = METHODS[name] as (igdb: Browser) => PromiseLike<unknown>;
      const { igdb, refused } = through(50);
      expect(await ask(igdb)).toEqual((await ask(through(500).igdb)) as object);
      expect([name, refused.length]).toEqual([name, 1]);
    }
  });

  test("a limit of the caller's is refused, and alone", async () => {
    const { igdb } = through(50);
    const asked = igdb.games.limit(60).execute();
    const [refused, one, many, count] = await Promise.allSettled([
      asked,
      igdb.games.select("name").findById(3),
      igdb.games.select("name").findByIds(ids),
      igdb.games.count(),
    ]);
    expect(refused).toMatchObject({ status: "rejected", reason: { status: 400 } });
    expect(String((refused as PromiseRejectedResult).reason)).toContain("proxy's maximum of 50");
    expect(one).toMatchObject({ value: { id: 3, name: "Game 3" } });
    expect((many as PromiseFulfilledResult<unknown[]>).value).toHaveLength(GAMES);
    expect(count).toEqual({ status: "fulfilled", value: GAMES });
    // It stays refused once the proxy has said it.
    await expect(igdb.games.limit(60).execute()).rejects.toThrow("limit 60 is above");
  });

  test("an answer read in pages is cached whole", async () => {
    const { igdb, sent } = through(50);
    const games = igdb.games.select("name").cache(60_000);
    const first = await games.findByIds(ids);
    const requests = sent.length;
    expect(await games.findByIds(ids)).toEqual(first);
    expect(sent).toHaveLength(requests);
  });

  test("rows asked for by id go together, with those asked for one by one", async () => {
    const { igdb, sent } = through(50);
    await igdb.games.select("name").findByIds(ids);
    sent.length = 0;
    const games = igdb.games.select("slug");
    const [many, one] = await Promise.all([games.findByIds(ids), games.findById(3)]);
    expect(many).toHaveLength(GAMES);
    expect(one).toEqual({ id: 3, slug: "game-3" });
    // Three pages in one request, one of them with the row asked for alone.
    expect(sent.map((body) => body.match(/limit \d+;/g))).toEqual([["limit 50;", "limit 50;", "limit 31;"]]);
  });

  test("a proxy that accepts no row fails rather than ask forever", async () => {
    const { igdb, refused } = through(0);
    const calls = [igdb.games.findByIds([1, 2]), igdb.games.findById(1), igdb.games.findByIds([1])];
    for (const answer of await Promise.allSettled(calls.map((call) => call.execute())))
      expect(answer).toMatchObject({ status: "rejected", reason: { status: 400 } });
    expect(refused.length).toBeLessThan(10);
  });

  test("a call aborted between two pages stops", async () => {
    const controller = new AbortController();
    const { igdb, sent } = through(50, () => controller.abort(new Error("gone")));
    const reading = all(igdb.games.select("name").iterate({ signal: controller.signal }));
    await expect(reading).rejects.toThrow("gone");
    expect(sent).toHaveLength(1);
  });
});

describe("a query read in pages", () => {
  const request = (endpoint: "games" | "covers", limit: number): QueryRequest => ({
    endpoint,
    path: endpoint,
    kind: "list",
    hasSearch: false,
    fields: [],
    limit,
    body: `limit ${limit};`,
    inPages: true,
  });
  const refusal = (limit: number, most: number) => {
    const cause = `limit ${limit} is above this proxy's maximum of ${most}`;
    return new QueryError(cause, { status: 400, details: [{ title: "Bad Request", status: 400, cause }] });
  };

  /** Reads 500 of `count` rows from a proxy that accepts `most` at a time. */
  async function read(count: number, most: number) {
    const sent: string[] = [];
    const batcher = new Batcher(
      async (_path, body) => {
        const [, limit, offset] = (/limit (\d+);(?: offset (\d+);)?$/.exec(body) ?? []).map(Number);
        if (Number(limit) > most) throw refusal(Number(limit), most);
        sent.push(body);
        const start = offset || 0;
        const page = Math.max(0, Math.min(Number(limit), count - start));
        return { data: rows(page, () => ({})).map(({ id }) => start + id), total: count };
      },
      { autoBatch: false },
    );
    return { ...(await batcher.run(request("games", 500))), requests: sent.length };
  }
  const first = (count: number) => Array.from({ length: count }, (_, i) => i + 1);

  test("holds the rows asked for and no more, with the total of them all", async () => {
    expect(await read(600, 70)).toEqual({ data: first(500), total: 600, requests: 8 });
    expect(await read(500, 100)).toEqual({ data: first(500), total: 500, requests: 5 });
  });

  test("ends with a page that is not full", async () => {
    expect(await read(30, 70)).toEqual({ data: first(30), total: 30, requests: 1 });
    expect(await read(0, 70)).toEqual({ data: [], total: 0, requests: 1 });
  });

  test("is not one that failed for another reason", async () => {
    const paths: string[] = [];
    const batcher = new Batcher(
      async (path) => {
        paths.push(path);
        if (path === "games") throw refusal(500, 0);
        await Bun.sleep(5);
        throw new QueryError("no such endpoint", { status: 404 });
      },
      { autoBatch: false },
    );
    const answers = await Promise.allSettled([
      batcher.run(request("games", 500)),
      batcher.run(request("covers", 500)),
    ]);
    expect(answers[1]).toMatchObject({ status: "rejected", reason: { status: 404 } });
    expect(paths.filter((path) => path === "covers")).toHaveLength(1);
  });
});

describe("rowsFrom()", () => {
  const part = (body: string, start: number, limit: number, request: Partial<QueryRequest> = {}) =>
    rowsFrom(
      {
        endpoint: "games",
        path: "games",
        kind: "list",
        hasSearch: false,
        fields: [],
        limit: 500,
        body,
        ...request,
      },
      start,
      limit,
    );

  test("counts rows in the order of the query, by id without one", () => {
    expect(part("fields name; where rating > 5; limit 500;", 0, 50).body).toBe(
      "fields name; where rating > 5; sort id asc; limit 50;",
    );
    expect(part("fields name; sort rating desc; limit 500;", 50, 50).body).toBe(
      "fields name; sort rating desc; limit 50; offset 50;",
    );
    expect(part("limit 500;", 50, 50).body).toBe("sort id asc; limit 50; offset 50;");
    expect(part("sort id asc; limit 500;", 50, 50).body).toBe("sort id asc; limit 50; offset 50;");
  });

  test("starts after the query's own offset", () => {
    expect(part("fields name; sort id asc; limit 500; offset 1000;", 450, 50).body).toBe(
      "fields name; sort id asc; limit 50; offset 1450;",
    );
    expect(part("fields name; sort id asc; limit 500; offset 1000;", 0, 50).body).toEndWith("offset 1000;");
  });

  test("leaves a search in its own order", () => {
    expect(part('search "zelda"; limit 100;', 50, 50, { hasSearch: true }).body).toBe(
      'search "zelda"; limit 50; offset 50;',
    );
  });

  test("a text of the query that looks like an order or a limit is only a text", () => {
    const where = 'where name = "x sort name asc; limit 500; offset 3;";';
    expect(part(`${where} limit 500;`, 0, 50).body).toBe(`${where} sort id asc; limit 50;`);
  });

  test("says how many rows it is for", () => {
    const whole = { limit: 500, maxRows: 500, halvable: 500 };
    expect(part("limit 500;", 50, 50, whole)).toMatchObject({ limit: 50, maxRows: 50, halvable: 50 });
    expect(part("limit 500;", 50, 50, { limit: 8, maxRows: 500 })).toMatchObject({ limit: 8, maxRows: 50 });
    expect("halvable" in part("limit 500;", 50, 50)).toBe(false);
  });
});
