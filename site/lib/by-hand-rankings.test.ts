// The calendar and the rankings on a few rows that part a careless code from a
// right one: igdb-kit's and the one by hand give the same there, what is written here.
import { expect, test } from "bun:test";
import { relationalFake } from "../../packages/igdb-kit/test/unit/helpers";
import { clientOn, codeOf, kitScope, run } from "../scripts/hand-run.ts";
import { RANKINGS } from "./by-hand-rankings";
import { waysOf } from "./ways";

process.env.IGDB_TOKEN ??= "token";
type Tables = Parameters<typeof relationalFake>[0];
const wayOf = (name: string, id: string) => waysOf(name).find((way) => way.id === id);

/** What the two codes of an example call `list` on these rows, once changed as a reader would. */
async function both(name: string, list: string, tables: Tables, edit = (code: string) => code) {
  const network = () => {
    const { fetch } = relationalFake(tables);
    // It reads a request spaced as igdb-kit writes its own.
    const spaced = (body: unknown) => String(body).replace(/\s+/g, " ").replace(/, /g, ",").trim();
    return ((url: string, init?: RequestInit) =>
      fetch(url, { ...init, body: spaced(init?.body) })) as typeof fetch;
  };
  const kit = await run(edit(await codeOf(name)), kitScope(clientOn(network())));
  const hand = await run(edit(wayOf(name, "fetch")?.code ?? ""), { fetch: network() });
  type Names = Record<string, unknown>;
  const compared = (mine: Names) => RANKINGS[name]?.same?.(kit.names, mine) ?? [kit.names[list], mine[list]];
  const [own, mine] = compared(hand.names);
  expect([name, mine]).toEqual([name, own]);
  const listed = (names: Names) => [names[list]].flat() as { game: { id: number; name: string } }[];
  const given = listed(hand.names);
  // scripts/by-hand.ts compares the same on IGDB: it has to see another order, and a game less.
  for (const wrong of given.length > 1 ? [[...given].reverse(), given.slice(0, -1)] : [])
    expect([name, compared({ ...hand.names, [list]: wrong })[1]]).not.toEqual([name, own]);
  return { kit: listed(kit.names), hand: given };
}
const namesOf = (list: { game: { name: string } }[]) => list.map(({ game }) => game.name);

const [DAY, MONTH, YEAR] = [0, 1, 2];
const [OFFLINE, CANCELLED] = [4, 5];
/** Each game with its dates: the day, how precise it is, and where it stands. */
const dated: [name: string, dates: [day: string, format?: number, status?: number][], game?: object][] = [
  [
    "Known by its day at last",
    [
      ["2027-01-01", MONTH],
      ["2027-01-20", DAY],
    ],
  ],
  ["Out on two days", [["2027-01-12"], ["2027-01-09"]]],
  ["In January, no more is known", [["2027-01-01", MONTH]]],
  ["On January 1st", [["2027-01-01"]]],
  ["Cancelled", [["2027-01-05", DAY, CANCELLED]]],
  ["Taken offline", [["2027-01-05", DAY, OFFLINE]]],
  // Some old rows of IGDB have a year on its first day.
  ["In 2027, no more is known", [["2027-01-01", YEAR]]],
  ["In February, no more is known", [["2027-02-01", MONTH]]],
  ["On January 31st", [["2027-01-31"]]],
  ["On February 1st", [["2027-02-01"]]],
  ["An edition of a game", [["2027-01-03"]], { version_parent: 1, hypes: 0 }],
];
const calendar: Tables = {
  games: dated.map(([name, , game], i) => ({ id: i + 1, name, game_type: 0, hypes: 5, ...game })),
  release_dates: dated
    .flatMap(([, dates], i) =>
      dates.map(([day, date_format = DAY, status]) => ({
        game: i + 1,
        date: Date.parse(day) / 1000,
        date_format,
        ...(status ? { status } : {}),
        platform: 167,
        human: `${day}, ${date_format}`,
      })),
    )
    .map((row, i) => ({ id: i + 1, ...row })),
};
const JANUARY = [
  "On January 1st",
  "In January, no more is known",
  "Out on two days",
  "Known by its day at last",
  "On January 31st",
];

test("a calendar by hand is right for its month, and for the next one too", async () => {
  const andFebruary = (code: string) =>
    code.replace('"2027-02-01"', '"2027-03-01"').replace("Date.UTC(2027, 1, 1)", "Date.UTC(2027, 2, 1)");
  for (const name of ["releases", "fn-GamesQuery.releases"]) {
    const { kit, hand } = await both(name, "january", calendar);
    expect([name, ...namesOf(hand)]).toEqual([name, ...JANUARY]);
    // "keeps every date of a game"
    const [first] = kit.filter(({ game }) => game.name === "Known by its day at last");
    expect(first).toMatchObject({ release: { day: 20 }, releases: [{ day: null }, { day: 20 }] });
    // Seven rows for five games.
    expect(wayOf(name, "apicalypse")?.note).toContain("a game can be there several times");
    const longer = await both(name, "january", calendar, andFebruary);
    expect([name, ...namesOf(longer.hand)]).toEqual([
      name,
      ...JANUARY,
      "On February 1st",
      "In February, no more is known",
    ]);
  }
});

const LATER = Math.floor(Date.now() / 1000) + 1_000_000;
/** Games of these ids; the second one is in the measures alone, as one that IGDB has deleted. */
const gamesOf = (ids: number[], game: object = {}) =>
  ids.filter((id) => id !== 2).map((id) => ({ id, name: `Game ${id}`, game_type: 0, ...game }));
const upTo = (n: number, from = 1) => Array.from({ length: n }, (_, i) => from + i);
/** The rows of a measure, from the highest value. */
const measure = (popularity_type: number, games: [id: number, value: number][]) =>
  games.map(([game_id, value]) => ({
    id: popularity_type * 10_000 + game_id,
    game_id,
    popularity_type,
    value,
  }));

test("the most played games by hand are as many as asked for, and in their order", async () => {
  const played = upTo(40);
  const tables = {
    games: gamesOf(played).map((game) => (game.id === 3 ? { ...game, version_parent: 1 } : game)),
    popularity_primitives: measure(
      3,
      played.map((id) => [id, 100 - id]),
    ),
  };
  const all = await both("fn-GamesQuery.popular", "trending", tables);
  expect(all.hand.map(({ game }) => game.id)).toEqual([1, ...upTo(9, 3)]);
  // The guide's own keeps the main games: the third is an edition.
  const main = await both("popular", "trending", tables);
  expect(main.hand.map(({ game }) => game.id)).toEqual([1, ...upTo(19, 4)]);
});

test("the most awaited games by hand are read beyond the 500 first, which are out", async () => {
  const [out, awaited] = [upTo(500), upTo(30, 501)];
  const { hand } = await both("awaited", "awaited", {
    games: [
      ...gamesOf(out, { first_release_date: 1 }),
      ...gamesOf(awaited, { first_release_date: LATER }).reverse(),
    ],
    popularity_primitives: measure(
      2,
      // Two of them have one value.
      [...out, ...awaited].map((id) => [id, id === 504 ? 497 : 1000 - id]),
    ),
  });
  expect(hand.map(({ game }) => game.id)).toEqual(upTo(20, 501));
});

/** Below a hundred games in one measure, below two hundred others in the other. */
const HIGH = 999;
test("a ranking of two measures by hand finds the game that is high in both, first in none", async () => {
  for (const [name, list, a, b] of [
    ["weighted", "top", 3, 34],
    ["fn-GamesQuery.weightedPopular", "top", 2, 3],
  ] as const) {
    const [first, second] = [upTo(100), upTo(500, 101)];
    const { hand } = await both(name, list, {
      games: gamesOf([...first, ...second, HIGH]),
      popularity_primitives: [
        ...measure(a, [...first.map((id): [number, number] => [id, 1000 - id]), [HIGH, 800]]),
        // The first of the other measure is the last one here, past the 500 that are read.
        ...measure(b, [...second.map((id): [number, number] => [id, 10 - id / 1000]), [HIGH, 9.7], [1, 0.1]]),
      ],
    });
    expect([name, hand[0]]).toEqual([
      name,
      expect.objectContaining({ game: { id: HIGH, name: `Game ${HIGH}` }, values: { [a]: 800, [b]: 9.7 } }),
    ]);
  }
  expect(Object.keys(RANKINGS)).toHaveLength(7);
});
