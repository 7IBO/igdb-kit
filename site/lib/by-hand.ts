// The examples of the docs as they are written without igdb-kit, for the tab
// "fetch" over the code. An example that is one request, and gives its rows,
// needs nothing here: its code comes from the request itself. These are the
// others, as short as a careful developer writes them, and still right for
// another game than the one asked for. scripts/by-hand.ts runs each on IGDB
// beside igdb-kit's own, and refuses it when the answers differ.
// biome-ignore-all lint/suspicious/noTemplateCurlyInString: the code shown fills its own strings
import { RANKINGS } from "./by-hand-rankings";
import { ROWS } from "./by-hand-rows";
import { fetchCode } from "./code";
import {
  type ByHand,
  byId,
  byStoreId,
  caching,
  expanded,
  family,
  idsOf,
  inFiveSeconds,
  MAIN_GAMES,
  MORE,
  NONE,
  one,
  readAnswers,
  several,
} from "./hand-code";

/** By the name of the example: `fn-` for a function's own, the others stand in a guide. */
export const BY_HAND: Record<string, ByHand> = {
  ...ROWS,
  ...RANKINGS,
  "first-query": {
    code: `const twitch = await fetch("https://id.twitch.tv/oauth2/token", {
  method: "POST",
  body: new URLSearchParams({
    client_id: process.env.TWITCH_CLIENT_ID!,
    client_secret: process.env.TWITCH_CLIENT_SECRET!,
    grant_type: "client_credentials",
  }),
});
const { access_token } = await twitch.json(); // ends after about 60 days

const res = await fetch("https://api.igdb.com/v4/games", {
  method: "POST",
  headers: {
    "Client-ID": process.env.TWITCH_CLIENT_ID!,
    Authorization: \`Bearer \${access_token}\`,
  },
  body: \`
    fields name, first_release_date, cover.image_id;
    where platforms = (167);
    sort total_rating_count desc;
    limit 2;
  \`,
});
if (!res.ok) throw new Error(\`IGDB answered \${res.status}\`);
const games = await res.json();

console.log(games);`,
  },
  upcoming: {
    only: "fetch",
    code: one("release_dates", "fields date, human, game.name; where date >= ${now}; sort date asc;", {
      before: "const now = Math.floor(Date.now() / 1000);",
      after: `const upcoming = (await res.json()) as { date?: number }[];

const dates = upcoming.map((r) => r.date && new Date(r.date * 1000));`,
    }),
  },
  steam: {
    note: MORE,
    code: byStoreId(1, ["292030", "570"], ["name", "cover.image_id"], "?.name"),
  },
  concepts: {
    note: MORE,
    code: byStoreId(36, ["201930", "204794"], ["name", "game_type", "version_parent"], "?.name"),
  },
  "time-to-beat": {
    note: MORE,
    code: one("game_time_to_beats", "fields normally, game_id; where game_id = (1942,1020); limit 500;", {
      after: `type Times = { id: number; game_id: number; normally?: number };
const rows = (await res.json()) as Times[];
const times = new Map(rows.map((row) => [row.game_id, row]));

times.get(1942);`,
    }),
    same: (kit, hand) => [
      byId<{ normally: number }[]>(kit.times).map(([game, [row]]) => [game, row?.normally]),
      byId<{ normally: number }>(hand.times).map(([game, row]) => [game, row.normally]),
    ],
  },
  "first-dates": {
    note: MORE,
    code: one("release_dates", "fields human, game; where game = (1942,1020); sort date asc; limit 500;", {
      after: `const rows = (await res.json()) as { game: number; human: string }[];
const first = new Map<number, string>();
for (const { game, human } of rows)
  if (!first.has(game)) first.set(game, human);`,
    }),
    same: (kit, hand) => [
      byId<{ human: string }[]>(kit.first).map(([game, [row]]) => [game, row?.human]),
      byId(hand.first),
    ],
  },
  subsidiaries: {
    note: MORE,
    code: one("companies", "fields name; where parent = 104; sort id asc; limit 500;", {
      after: "const studios = await res.json();",
    }),
    same: (kit, hand) => [kit.studios.get(104), hand.studios],
  },
  expand: { note: NONE, code: expanded("full", "full[0]?.platforms") },
  "fn-NamedFilter.named": {
    code: fetchCode(
      { endpoint: "games", returns: "count" },
      'where platforms.abbreviation = "PS5" | platforms.name = "Nintendo Switch";',
    ),
  },
  "fn-GameFilters.developedBy": {
    code: several(`
${idsOf("FromSoftware")}
const games = await ask<{ id: number; name: string }[]>(
  "games",
  \`fields name; where involved_companies.company = (\${ids}) & involved_companies.developer = true; sort rating_count desc;\`,
);`),
  },
  "fn-GameFilters.publishedBy": {
    code: several(`
${idsOf("Nintendo")}
const { count } = await ask<{ count: number }>(
  "games/count",
  \`where ${MAIN_GAMES} & involved_companies.company = (\${ids}) & involved_companies.publisher = true;\`,
);`),
  },
  "fn-Executable.execute": { code: inFiveSeconds("fields name; limit 5;") },
  timeout: { code: inFiveSeconds('fields name; search "zelda";') },
  "fn-Query.cache": caching('await cached("genres", "fields name; limit 500;", 86_400_000);'),
  keep: caching('const genres = await cached("genres", "fields name; limit 50;", 24 * 3600_000);'),
  "fn-Query.firstOrThrow": {
    code: one("platforms", 'where slug = "ps5"; limit 1;', {
      after: `const [platform] = (await res.json()) as { id: number }[];
if (!platform) throw new Error("No platform has this slug");
platform.id;`,
    }),
  },
  "fn-Query.findById": {
    code: several(`
const findGame = async (id: number) => {
  const [game] = await ask<{ id: number; name: string }[]>(
    "games",
    \`fields name; where id = \${id};\`,
  );
  return game ?? null;
};
await findGame(1942);
await findGame(999_999_999);`),
  },
  "fn-Query.findByIdOrThrow": {
    code: one("games", "fields name; where id = 1942;", {
      after: `const [game] = (await res.json()) as { id: number; name: string }[];
if (!game) throw new Error("No game has the id 1942");
game.name;`,
    }),
  },
  "fn-Query.findByIds": {
    note: "IGDB refuses more than 500 ids here, and an empty list. igdb-kit takes any number",
    code: one("games", "fields name; where id = (${ids}); limit ${ids.length};", {
      before: "const ids = [1942, 1020];",
      after: `const rows = (await res.json()) as { id: number; name: string }[];
// IGDB gives them in its own order.
rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));`,
    }),
  },
  "fn-Query.findBy": {
    note: MORE,
    code: one("games", "fields name; where version_parent = 1942; sort id asc; limit 500;", {
      after: `const editions = (await res.json()) as { id: number; name: string }[];
editions[0];`,
    }),
    same: (kit, hand) => [kit.editions.get(1942), hand.editions],
  },
  "fn-Query.linkedBy": {
    note: MORE,
    code: one(
      "multiquery",
      `
    query games "game" {
      fields name;
      where id = 1942;
    };
    query games "editions" {
      fields name, version_title;
      where version_parent = 1942;
      sort id asc;
      limit 500;
    };
  `,
      {
        after: `type Game = { id: number; name: string; version_title?: string };
const answers = (await res.json()) as { name: string; result: Game[] }[];
const read = (name: string) =>
  answers.find((answer) => answer.name === name)?.result ?? [];
const [game] = read("game");
const witcher = game && { ...game, editions: read("editions") };
witcher?.editions[0];`,
      },
    ),
  },
  "fn-Query.withCount": {
    code: one("games", "fields name; where rating >= 90; limit 20;", {
      after: `const data = (await res.json()) as { id: number; name: string }[];
const total = Number(res.headers.get("x-count"));
total;
data.length < total; // on the next pages, add the offset`,
    }),
    same: (kit, hand) => [
      [kit.page.data, kit.page.total],
      [hand.data, hand.total],
    ],
  },
  "fn-GamesQuery.findByExternalIds": {
    note: MORE,
    code: byStoreId(1, ["292030"], ["name"]),
  },
  "fn-GamesQuery.popular": {
    only: "fetch",
    code: several(`
const rows = await ask<{ game_id: number; value: number }[]>(
  "popularity_primitives",
  "fields game_id, value; where popularity_type = 3; sort value desc; limit 10;",
);
const games = await ask<{ id: number; name: string }[]>(
  "games",
  \`fields name; where id = (\${rows.map((row) => row.game_id)}); limit 10;\`,
);
const trending = rows.flatMap(({ game_id, value }) => {
  const game = games.find((g) => g.id === game_id);
  return game ? [{ game, value }] : [];
});
trending[0];`),
  },
  "fn-GamesQuery.catalog": {
    note: "igdb-kit also gives the roles of each game, and reads on beyond 500 rows",
    code: one(
      "involved_companies",
      "fields game.name, game.first_release_date; where company = 1012 & developer = true; sort id asc; limit 500;",
      {
        after: `type Game = { id: number; name: string; first_release_date?: number };
const rows = (await res.json()) as { game: Game }[];
// A company can have two rows on one game.
const games = new Map(rows.map((row) => [row.game.id, row.game]));
const day = (game: Game) => game.first_release_date ?? Infinity;
const fromSoftware = [...games.values()].sort(
  (a, b) => day(a) - day(b) || a.id - b.id,
);
fromSoftware[0];`,
      },
    ),
    same: (kit, hand) => [
      kit.fromSoftware.map((entry: { game: object }) => entry.game),
      hand.fromSoftware.map(({ first_release_date, ...game }: { first_release_date?: number }) => game),
    ],
  },
  "fn-GameLinkedQuery.findByGames": {
    note: MORE,
    code: one(
      "release_dates",
      "fields date, platform.name, game; where game = (1942,1020); sort id asc; limit 500;",
      {
        after: `type Row = { id: number; game: number; date?: number; platform: { name: string } };
const rows = (await res.json()) as Row[];
const dates = new Map<number, Row[]>();
for (const row of rows) dates.set(row.game, [...(dates.get(row.game) ?? []), row]);
dates.get(1942)?.[0];`,
      },
    ),
    same: (kit, hand) => [
      byId<object[]>(kit.dates).map(([game, rows]) => [game, rows.map((row) => ({ ...row, game }))]),
      byId(hand.dates),
    ],
  },
  "fn-IGDBClient.batch": {
    code: one(
      "multiquery",
      `
    query games "game" {
      fields name;
      where id = 1942;
    };
    query games/count "total" {
      where rating >= 90;
    };
  `,
      {
        after: `${readAnswers}
const game = read("game")?.result?.[0];
const total = read("total")?.count;
game;
total;`,
      },
    ),
  },
  batch: {
    code: one(
      "multiquery",
      `
    query games "top" {
      fields name;
      sort total_rating_count desc;
      limit 5;
    };
    query games/count "total" {
      where total_rating >= 90;
    };
  `,
      {
        after: `${readAnswers}
const top = read("top")?.result;
const total = read("total")?.count;`,
      },
    ),
  },
  together: {
    code: several(`
type Row = { id: number; name: string };
const [games, genres] = await Promise.all([
  ask<Row[]>("games", "fields name; where id = 1942;"),
  ask<Row[]>("genres", "fields name; limit 50;"),
]);
const game = games[0] ?? null;`),
  },
  "fn-IGDBClient.expand": {
    note: NONE,
    code: expanded("[witcher]", "witcher?.platforms[0]"),
  },
  "fn-IGDBClient.defineView": {
    only: "fetch",
    note: MORE,
    code: several(`
type Row = { id: number; [field: string]: unknown };
type Time = Row & { game_id: number };
type Character = Row & { games: number[] };

async function gamePages(which: string) {
  const games = await ask<Row[]>("games", \`fields name, cover.image_id; \${which}\`);
  if (!games.length) return []; // IGDB refuses an empty list
  const ids = games.map((game) => game.id);
  const answers = await ask<{ name: string; result?: Row[] }[]>(
    "multiquery",
    \`
      query game_time_to_beats "times" {
        fields normally, completely, game_id;
        where game_id = (\${ids});
        sort id asc;
        limit 500;
      };
      query characters "characters" {
        fields name, mug_shot.image_id, games;
        where games = (\${ids});
        sort id asc;
        limit 500;
      };
    \`,
  );
  const read = (name: string) =>
    answers.find((answer) => answer.name === name)?.result ?? [];
  const times = read("times") as Time[];
  const characters = read("characters") as Character[];
  return games.map((game) => ({
    ...game,
    timeToBeat: times.filter((time) => time.game_id === game.id),
    characters: characters.filter(({ games }) => games.includes(game.id)),
  }));
}
const [witcher] = await gamePages("where id = 1942;");
const best = await gamePages("where rating >= 90; limit 20;");
witcher;
best;`),
    same: (kit, hand) => {
      // igdb-kit leaves out the fields that join the rows to their game.
      const alone = ({ game_id, games, ...row }: { game_id?: number; games?: number[] }) => row;
      type Page = { timeToBeat: object[]; characters: object[] };
      const page = (game: Page) => ({
        ...game,
        timeToBeat: game.timeToBeat.map(alone),
        characters: game.characters.map(alone),
      });
      return [kit.value, [page(hand.witcher), hand.best.map(page)]];
    },
  },
  view: {
    note: MORE,
    code: one(
      "multiquery",
      `
    query games "game" {
      fields name, cover.image_id;
      where id = 1942;
    };
    query game_time_to_beats "playtime" {
      fields normally;
      where game_id = 1942;
    };
    query characters "characters" {
      fields name;
      where games = (1942);
      sort id asc;
      limit 500;
    };
    query games "editions" {
      fields name;
      where version_parent = 1942;
      sort id asc;
      limit 500;
    };
  `,
      {
        after: `type Row = { id: number; name?: string };
const answers = (await res.json()) as { name: string; result: Row[] }[];
const read = (name: string) =>
  answers.find((answer) => answer.name === name)?.result ?? [];
const [game] = read("game");
const witcher = game && {
  ...game,
  playtime: read("playtime"),
  characters: read("characters"),
  editions: read("editions"),
};

witcher?.characters[0];
witcher?.editions.length;`,
      },
    ),
  },
  family: family(`family?.children;
family?.editions;
family?.bundles;
family?.series;
family?.parent;`),
  "fn-GamesQuery.family": family(),
  popular: {
    note: "A narrow filter can leave fewer than 20 of these 500 games. igdb-kit then reads on",
    only: "fetch",
    code: several(`
const rows = await ask<{ game_id: number; value: number }[]>(
  "popularity_primitives",
  "fields game_id, value; where popularity_type = 3; sort value desc; limit 500;",
);
const games = await ask<{ id: number; name: string }[]>(
  "games",
  \`fields name, cover.image_id; where id = (\${rows.map((row) => row.game_id)}) & ${MAIN_GAMES}; limit 500;\`,
);
const byId = new Map(games.map((game) => [game.id, game]));
const trending = rows
  .flatMap(({ game_id, value }) => {
    const game = byId.get(game_id);
    return game ? [{ game, value }] : [];
  })
  .slice(0, 20);

trending[0];`),
  },
  "fn-GamesQuery.series": {
    note: "igdb-kit also gives the series of each game, and reads on beyond 500 rows",
    code: several(`
type Relation = { parent_collection: number; child_collection: number };
const relations = await ask<Relation[]>(
  "collection_relations",
  "fields parent_collection, child_collection; sort id asc; limit 500;",
);
// The series, its sub-series, and theirs.
const ids = new Set([106]);
for (const id of ids)
  for (const { parent_collection, child_collection } of relations)
    if (parent_collection === id) ids.add(child_collection);

type Game = { id: number; name: string; first_release_date?: number };
const rows = await ask<{ game: Game }[]>(
  "collection_memberships",
  \`fields game.name, game.first_release_date; where collection = (\${[...ids]}); sort id asc; limit 500;\`,
);
// A game can be in two of them.
const games = new Map(rows.map((row) => [row.game.id, row.game]));
const day = (game: Game) => game.first_release_date ?? Infinity;
const zelda = [...games.values()].sort((a, b) => day(a) - day(b) || a.id - b.id);
zelda[0];`),
    same: (kit, hand) => [kit.zelda.map((entry: { game: object }) => entry.game), hand.zelda],
  },
};
