import { describe, expect, test } from "bun:test";
import { GameLinkedQuery, GamesQuery, PopularityType, Query, QueryError } from "../../src";
import type { WhereRoot } from "../../src/query/where";
import { apicalypseError, fastPauses, mockFetch, testClient } from "./helpers";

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
  ...[
    "constructor",
    "entity",
    "state",
    "with",
    "narrow",
    "checked",
    "later",
    "made",
    "byIds",
    "oneById",
    "pageByIds",
    "rowsByIds",
  ],
  ...["pageRows", "fitsOneRequest", "validateExclude", "runFindByIds", "readIds", "rowsAndTotal"],
  ...["iteratePages", "idOrder", "fieldsWithId", "cursorPages", "toRequest", "parse"],
]);

type Games = GamesQuery<{ id: number }>;
type Call = (games: Games) => PromiseLike<unknown>;
/** Each method, called as it should be, then with something that it refuses by itself. */
const QUERY: Record<string, [right: Call, wrong?: Call]> = {
  select: [(q) => q.select("name"), (q) => q.select(never)],
  exclude: [(q) => q.exclude("name" as never), (q) => q.exclude(never)],
  where: [(q) => q.where((g) => g.id.eq(1942)), (q) => q.where(never)],
  sort: [(q) => q.sort("name"), (q) => q.sort(never)],
  search: [(q) => q.search("zelda"), (q) => q.search(never)],
  limit: [(q) => q.limit(5), (q) => q.limit(501)],
  offset: [(q) => q.offset(5), (q) => q.offset(-1)],
  cache: [(q) => q.cache(), (q) => q.cache(0)],
  linkedBy: [(q) => q.linkedBy("version_parent"), (q) => q.linkedBy(never)],
  first: [(q) => q.first()],
  firstOrThrow: [(q) => q.firstOrThrow()],
  findById: [(q) => q.findById(1942), (q) => q.findById(Number.NaN)],
  findByIdOrThrow: [(q) => q.findByIdOrThrow(1942), (q) => q.findByIdOrThrow(Number.NaN)],
  findByIds: [(q) => q.findByIds([1942]), (q) => q.findByIds([Number.NaN])],
  findBy: [(q) => q.findBy("version_parent", [1942]), (q) => q.findBy("name" as never, [])],
  removed: [(q) => q.removed([1942]), (q) => q.removed([Number.NaN])],
  count: [(q) => q.count()],
  withCount: [(q) => q.withCount()],
  iterate: [(q) => q.iterate().next(), (q) => q.iterate({ pageSize: 0 }).next()],
  sync: [(q) => q.sync({ ids: [1942] }).next(), (q) => q.sync({ ids: [Number.NaN] }).next()],
};
const GAMES: typeof QUERY = {
  findByExternalIds: [(q) => q.findByExternalIds(1, ["292030"]), (q) => q.findByExternalIds(never, [])],
  popular: [(q) => q.popular(PopularityType.IGDBVisits), (q) => q.popular(never)],
  weightedPopular: [
    (q) => q.weightedPopular({ [PopularityType.IGDBVisits]: 1 }),
    (q) => q.weightedPopular({}),
  ],
  releases: [
    (q) => q.releases({ from: "2026-12-01", to: "2026-12-31" }),
    (q) => q.releases({ from: "December", to: "2026-12-31" }),
  ],
  family: [(q) => q.family(1942), (q) => q.family(Number.NaN)],
  series: [(q) => q.series(1), (q) => q.series(Number.NaN)],
  catalog: [(q) => q.catalog(1), (q) => q.catalog(Number.NaN)],
  match: [(q) => q.match("Dark Souls III"), (q) => q.match(never)],
};

/** How many requests were sent, once a batch has had the time to leave. */
const sent = async (calls: unknown[]) => {
  await Bun.sleep(20);
  return calls.length;
};

describe("a query that was refused", () => {
  test("keeps its first error whatever is called next, and sends nothing", async () => {
    expect(Object.keys(QUERY).sort()).toEqual(methodsOf(Query).sort());
    expect(Object.keys(GAMES).sort()).toEqual(methodsOf(GamesQuery).sort());
    expect(methodsOf(GameLinkedQuery)).toEqual(["findByGames"]);
    const { igdb, calls } = setup();
    const games = igdb.games.search("zelda").where((g) => g.slug.eq(never));
    const first = await thrownBy(games);
    expect(first).toBeInstanceOf(QueryError);
    for (const call of Object.values({ ...QUERY, ...GAMES }).flat() as Call[])
      expect([String(call), (await thrownBy(call(games))) === first]).toEqual([String(call), true]);
    const covers = igdb.covers.where((c) => c.image_id.eq(never));
    for (const ids of [[1942], [Number.NaN]])
      expect(await thrownBy(covers.findByGames(ids))).toBe(await thrownBy(covers));
    expect(await sent(calls)).toBe(0);
  });

  test("stops a batch before any of its queries leaves", async () => {
    const { igdb, calls } = setup();
    const games = igdb.games.where((g) => g.slug.eq(never));
    const first = await thrownBy(games);
    const [good, more] = [igdb.genres.select("name"), igdb.themes.first()];
    // No batch takes the `next()` of an iterator.
    const { iterate: _, sync: __, ...methods } = { ...QUERY, ...GAMES };
    for (const [call] of Object.values(methods)) {
      const wrong = call(games) as Games;
      for (const batch of [
        { wrong, good, more },
        { good, wrong, more },
        { good, more, wrong },
      ])
        expect([String(call), (await thrownBy(igdb.batch(batch))) === first]).toEqual([String(call), true]);
    }
    expect(await sent(calls)).toBe(0);
  });

  test("stops it as well when only its whole text is too long", async () => {
    const { igdb, calls } = setup();
    const good = igdb.genres.select("name");
    const long = igdb.games.where((g) => g.name.eq("a".repeat(32_000)));
    const view = igdb.defineView("games", { select: ["name"] }).where((g) => g.name.eq("a".repeat(32_000)));
    for (const wrong of [long, long.first(), long.count(), view])
      expect(await thrownBy(igdb.batch({ wrong, good }))).toBeInstanceOf(QueryError);
    expect(await sent(calls)).toBe(0);
  });

  test("a batch does not call the check() of an object that is not igdb-kit's", async () => {
    const { igdb } = setup();
    const mine = { execute: async () => 5, check: (row: { id: number }) => row.id > 0 } as never;
    const good = igdb.genres.select("name");
    expect<unknown>(await igdb.batch({ mine, good })).toEqual({ mine: 5, good: [] });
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

describe("a query that IGDB fails on each time", () => {
  fastPauses();

  test("is refused when it is written as a text, whatever the method, and never when it is built", async () => {
    // One that IGDB cannot read and a part of IGDB that is down give the same error.
    const row = { id: 1, game: 1942, game_id: 1942, uid: "292030", external_game_source: 1, value: 1 };
    const { fetch } = mockFetch((call) =>
      call.body.includes("platforms = (167")
        ? apicalypseError(500, "Internal Server Error", "Unexpected Server Error")
        : Response.json([row]),
    );
    const games = testClient(fetch, { retryTimeoutMs: undefined }).games.select("name", "slug");
    // `removed()` looks for ids alone, whatever the filter, and the three others take none.
    const { removed: _, family: __, series: ___, catalog: ____, ...methods } = { ...QUERY, ...GAMES };
    for (const [call] of Object.values(methods)) {
      const text = await thrownBy(call(games.where("platforms = (167)")));
      const built = await thrownBy(call(games.where((g) => g.platforms.any(167, 48))));
      expect([String(call), (text as Error)?.message, (built as Error)?.message]).toEqual([
        String(call),
        expect.stringMatching(/^Invalid query on .*IGDB answers others and fails on this one each time/),
        expect.stringMatching(
          /^IGDB server error 500 on \S+: Internal Server Error: Unexpected Server Error$/,
        ),
      ]);
    }
  });

  test("is not refused for a text that it does not hold", async () => {
    // Two relations away, a filter goes with the games alone: the rows that lead to them leave it out.
    const row = { id: 1, game: 1942, uid: "292030", external_game_source: 1 };
    const { fetch } = mockFetch((call) =>
      call.body.includes("country = 392") || call.body === "limit 1;"
        ? Response.json([row])
        : apicalypseError(500, "Internal Server Error", "Unexpected Server Error"),
    );
    const { games } = testClient(fetch, { retryTimeoutMs: undefined });
    const text = games.select("name").where("involved_companies.company.country = 392");
    for (const method of ["releases", "findByExternalIds", "match"]) {
      const error = (await thrownBy((GAMES[method] as [Call])[0](text))) as Error;
      expect([method, error?.name]).toEqual([method, "NetworkError"]);
    }
  });

  test("is judged apart from the same one, written as a text, that leaves at the same moment", async () => {
    const { fetch } = mockFetch((call) =>
      call.body === "limit 1;"
        ? Response.json([{ id: 1 }])
        : apicalypseError(500, "Internal Server Error", "Unexpected Server Error"),
    );
    const { games } = testClient(fetch, { retryTimeoutMs: undefined });
    const [text, built] = [games.where("platforms = (167)"), games.where((g) => g.platforms.any(167))];
    expect(text.toApicalypse()).toBe(built.toApicalypse());
    for (const pair of [
      [text, built],
      [text.findByIds([1942, 1020]), built.findByIds([1942, 1020])],
    ]) {
      const errors = (await Promise.all(pair.map(thrownBy))) as Error[];
      expect(errors.map((error) => error?.name)).toEqual(["QueryError", "NetworkError"]);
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
    "searchAll()": (igdb) => igdb.searchAll("zelda", { where: { game: (g) => g.themes.none(never) } }),
    "searchAll(), in IGDB's order": (igdb) =>
      igdb.searchAll("zelda", { order: "igdb", where: { game: (g) => g.themes.none(never) } }),
    "searchAll() of no text": (igdb) => igdb.searchAll("", { where: { game: (g) => g.themes.none(never) } }),
  };
  for (const [name, call] of Object.entries(wrong))
    test(name, async () => {
      const { igdb, calls } = setup();
      expect(await thrownBy(call(igdb))).toBeInstanceOf(QueryError);
      expect(await sent(calls)).toBe(0);
    });

  test("nothing else of the client takes a query or a filter", () => {
    const igdb = setup().igdb as unknown as Record<string, unknown>;
    const others = Object.keys(igdb).filter((name) => !(igdb[name] instanceof Query));
    const tested = ["batch", "defineView", "expand", "searchAll"];
    expect(others.sort()).toEqual([...tested, "popularitySnapshot", "raw", "webhooks"].sort());
  });

  test("expand() gives the error of its query before that of its rows", async () => {
    const { igdb } = setup();
    const genres = igdb.genres.select("naem" as never);
    const rows = [{ id: 1, genres: ["RPG"] }] as unknown as { id: number; genres: number[] }[];
    expect(await thrownBy(igdb.expand(rows, "genres", genres))).toBe(await thrownBy(genres));
  });

  test("where() of a function that fails by itself", async () => {
    const { igdb, calls } = setup();
    const visitor = undefined as { platform: number } | undefined;
    const own = (g: WhereRoot<"games">) => g.platforms.any((visitor as { platform: number }).platform);
    expect(await thrownBy(igdb.games.where(own))).toBeInstanceOf(TypeError);
    expect(await thrownBy(igdb.searchAll("zelda", { where: { game: own } }))).toBeInstanceOf(TypeError);
    expect(await sent(calls)).toBe(0);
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
      wrong.findByIds([Number.NaN]),
      wrong.iterate().next(),
    ])
      expect(await thrownBy(call)).toBe(error);
    const good = igdb.genres.select("name");
    for (const call of [wrong, wrong.first(), wrong.findByIds([1942]), wrong.withCount()])
      expect(await thrownBy(igdb.batch({ call, good }))).toBe(error);
    expect(await sent(calls)).toBe(0);
  });

  test("throws where it is defined, which gives a view to keep", () => {
    const { igdb } = setup();
    expect(() => igdb.defineView("games", { select: ["naem" as never] })).toThrow(/Unknown field "naem"/);
    expect(() =>
      igdb.defineView("games", { select: ["name"], with: { dates: igdb.release_dates.limit(501) } }),
    ).toThrow(/between 0 and 500/);
  });

  test("says what is wrong in a linked query, before what the view asks of it", () => {
    const { igdb } = setup();
    const editions = igdb.games.select("naem" as never).linkedBy("version_parent");
    expect(() => igdb.defineView("games", { select: ["name"], with: { editions } })).toThrow(/field "naem"/);
  });
});
