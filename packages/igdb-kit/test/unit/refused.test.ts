import { describe, expect, test } from "bun:test";
import { GameLinkedQuery, GamesQuery, PopularityType, Query, QueryError } from "../../src";
import { mockFetch, testClient } from "./helpers";

const never = undefined as never;
const setup = () => {
  const { fetch, calls } = mockFetch(() => Response.json([]));
  return { igdb: testClient(fetch), calls };
};
const thrownBy = (call: PromiseLike<unknown>) =>
  call.then(
    () => undefined,
    (error: unknown) => error,
  );

/** The names of the methods of a class, but for those that igdb-kit alone calls. */
const methodsOf = (Class: { prototype: object }) =>
  Object.getOwnPropertyNames(Class.prototype).filter((name) => !INNER.has(name));
const INNER = new Set([
  ...["constructor", "entity", "with", "checked", "made", "byIds", "oneById", "pageByIds", "rowsByIds"],
  ...["pageRows", "fitsOneRequest", "validateExclude", "runFindByIds", "readIds", "rowsAndTotal"],
  ...["iteratePages", "idOrder", "fieldsWithId", "cursorPages", "toRequest", "parse"],
]);

type Games = GamesQuery<{ id: number }>;
/** Each method, called as it should be: what the query was refused before is all that is wrong. */
const QUERY: Record<string, (games: Games) => PromiseLike<unknown>> = {
  select: (q) => q.select("name"),
  exclude: (q) => q.exclude(never),
  where: (q) => q.where("id = 1"),
  sort: (q) => q.sort("name"),
  search: (q) => q.search("zelda"),
  limit: (q) => q.limit(5),
  offset: (q) => q.offset(5),
  cache: (q) => q.cache(),
  linkedBy: (q) => q.linkedBy("version_parent"),
  first: (q) => q.first(),
  firstOrThrow: (q) => q.firstOrThrow(),
  findById: (q) => q.findById(1942),
  findByIdOrThrow: (q) => q.findByIdOrThrow(1942),
  findByIds: (q) => q.findByIds([]),
  findBy: (q) => q.findBy("version_parent", []),
  removed: (q) => q.removed([]),
  count: (q) => q.count(),
  withCount: (q) => q.withCount(),
  iterate: (q) => q.iterate().next(),
  sync: (q) => q.sync({ ids: [] }).next(),
};
const GAMES: typeof QUERY = {
  findByExternalIds: (q) => q.findByExternalIds(1, []),
  popular: (q) => q.popular(PopularityType.IGDBVisits),
  weightedPopular: (q) => q.weightedPopular({ [PopularityType.IGDBVisits]: 1 }),
  releases: (q) => q.releases({ from: "2026-12-01", to: "2026-12-31" }),
  family: (q) => q.family(1942),
  series: (q) => q.series(1),
  catalog: (q) => q.catalog(1),
  match: (q) => q.match("Dark Souls III"),
};

describe("a query that was refused", () => {
  test("keeps its first error whatever is called next, and sends nothing", async () => {
    expect(Object.keys(QUERY).sort()).toEqual(methodsOf(Query).sort());
    expect(Object.keys(GAMES).sort()).toEqual(methodsOf(GamesQuery).sort());
    expect(methodsOf(GameLinkedQuery)).toEqual(["findByGames"]);
    const { igdb, calls } = setup();
    const games = igdb.games.where((g) => g.slug.eq(never));
    const first = await thrownBy(games);
    expect(first).toBeInstanceOf(QueryError);
    for (const [name, call] of Object.entries({ ...QUERY, ...GAMES }))
      expect([name, await thrownBy(call(games))]).toEqual([name, first]);
    const covers = igdb.covers.where((c) => c.image_id.eq(never));
    expect(await thrownBy(covers.findByGames([]))).toBe(await thrownBy(covers));
    expect(calls).toHaveLength(0);
  });

  test("gives its error to the .catch() written after it, and to each one that waits for it", async () => {
    const { igdb } = setup();
    const messages: unknown[] = [];
    const page = igdb.games.where((g) => g.slug.eq(never)).first();
    await page.catch((error) => messages.push((error as Error).message));
    await page.then(undefined, (error) => messages.push((error as Error).message));
    await page.execute().catch((error) => messages.push((error as Error).message));
    expect(messages).toHaveLength(3);
    expect(new Set(messages).size).toBe(1);
    expect(messages[0]).toContain("slug");
  });

  test("throws it from toApicalypse(), which gives no promise", () => {
    const { igdb } = setup();
    expect(() => igdb.games.limit(501).toApicalypse()).toThrow(QueryError);
    expect(() => igdb.games.limit(501).first().toApicalypse()).toThrow(QueryError);
    expect(() => igdb.games.findById(-1).toApicalypse()).toThrow(QueryError);
  });

  test("points to the line that wrote it, not to the one that waits for it", async () => {
    const { igdb } = setup();
    for (const query of [igdb.games.select(never).limit(5), igdb.games.findById(Number.NaN)]) {
      // Awaited through a promise, which calls then() with nothing of this file on the stack.
      const error = (await Promise.resolve(query).catch((error: unknown) => error)) as Error;
      expect(error.stack).toContain("refused.test.ts");
    }
  });
});

describe("no call that gives a promise throws", () => {
  const wrong: Record<string, (igdb: ReturnType<typeof testClient>) => PromiseLike<unknown>> = {
    "select()": (igdb) => igdb.games.select("naem" as never),
    "exclude()": (igdb) => igdb.games.select("name").exclude("summary" as never),
    "where() of a text": (igdb) => igdb.games.where(never),
    "where() of a function": (igdb) => igdb.games.where((g) => g.rating.gte(89.5)),
    "sort()": (igdb) => igdb.games.sort("cover" as never),
    "search()": (igdb) => igdb.games.search(never),
    "limit()": (igdb) => igdb.games.limit(501),
    "offset()": (igdb) => igdb.games.offset(-1),
    "cache()": (igdb) => igdb.games.cache(0),
    "linkedBy()": (igdb) => igdb.games.linkedBy("name" as never),
    "findById()": (igdb) => igdb.games.findById(Number.NaN),
    "findByIdOrThrow()": (igdb) => igdb.games.findByIdOrThrow(Symbol("id") as never),
    "count()": (igdb) => igdb.games.where(`id = (${"1,".repeat(20_000)}1)`).count(),
    "withCount()": (igdb) => igdb.games.where(`id = (${"1,".repeat(20_000)}1)`).withCount(),
    "first()": (igdb) => igdb.games.where(`id = (${"1,".repeat(20_000)}1)`).first(),
    "firstOrThrow()": (igdb) => igdb.games.where(`id = (${"1,".repeat(20_000)}1)`).firstOrThrow(),
    "batch()": (igdb) => igdb.batch({ a: igdb.genres.select("name"), b: igdb.games.limit(501) }),
    "expand()": (igdb) =>
      igdb.expand([] as { id: number; genres: number[] }[], "genres", igdb.genres.limit(501)),
  };
  for (const [name, call] of Object.entries(wrong))
    test(name, async () => {
      const { igdb } = setup();
      expect(await thrownBy(call(igdb))).toBeInstanceOf(QueryError);
    });

  test("where() of a function that fails by itself", async () => {
    const { igdb, calls } = setup();
    const visitor = undefined as { platform: number } | undefined;
    const games = igdb.games.where((g) => g.platforms.any((visitor as { platform: number }).platform));
    expect(await thrownBy(games)).toBeInstanceOf(TypeError);
    expect(calls).toHaveLength(0);
  });
});

describe("a view", () => {
  test("rejects like its query, before its linked queries go out", async () => {
    const { igdb, calls } = setup();
    const view = igdb.defineView("games", {
      select: ["name"],
      with: { dates: igdb.release_dates.select("date") },
    });
    const wrong = view.where((g) => g.slug.eq(never));
    const error = await thrownBy(wrong);
    expect(error).toBeInstanceOf(QueryError);
    for (const call of [
      wrong.sort("name").limit(5).offset(5).cache(),
      wrong.search("zelda"),
      wrong.first(),
      wrong.count(),
      wrong.withCount(),
      wrong.findById(1942),
      wrong.findByIds([1942, 1020]),
      wrong.iterate().next(),
    ])
      expect(await thrownBy(call)).toBe(error);
    expect(calls).toHaveLength(0);
  });

  test("throws where it is defined, which gives a view to keep", () => {
    const { igdb } = setup();
    expect(() => igdb.defineView("games", { select: ["naem" as never] })).toThrow(/Unknown field "naem"/);
    expect(() =>
      igdb.defineView("games", { select: ["name"], with: { dates: igdb.release_dates.limit(501) } }),
    ).toThrow(/between 0 and 500/);
  });
});
