// The examples of the docs as they are written without igdb-kit, for the tab
// "fetch" over the code. An example that is one request, and gives its rows,
// needs nothing here: its code comes from the request itself. These are the
// others, as short as a careful developer writes them. scripts/by-hand.ts runs
// each on IGDB beside igdb-kit's own, and refuses it when the answers differ.
// biome-ignore-all lint/suspicious/noTemplateCurlyInString: the code shown fills its own strings
import { fetchCode } from "./code";

/** The request, then what reads its answer; `query` holds `${…}` when an earlier line gives a part of it. */
function one(path: string, query: string, { before = "", after = "" } = {}) {
  const lines = fetchCode({ endpoint: path, returns: "list" }, "", "", `\`${query}\``).split("\n");
  return [before, [...lines.slice(0, -1), after].join("\n")].filter(Boolean).join("\n\n");
}
/** Several requests: the call is written once, as a function. */
const several = (code: string) => `const query = async <T>(path: string, body: string): Promise<T> => {
  const res = await fetch(\`https://api.igdb.com/v4/\${path}\`, {
    method: "POST",
    headers: {
      "Client-ID": process.env.TWITCH_CLIENT_ID ?? "",
      Authorization: \`Bearer \${process.env.IGDB_TOKEN}\`,
    },
    body,
  });
  return res.json();
};

${code.trim()}`;

/** The games of some store ids, with the fields asked, then the one read at the end. */
const byStoreId = (source: number, uids: string[], fields: string[], read: string) =>
  one(
    "external_games",
    `fields uid, ${fields.map((f) => `game.${f}`).join(", ")}; where external_game_source = ${source} & uid = (${uids.map((uid) => `"${uid}"`).join(",")});`,
    {
      after: `const rows: { uid: string; game: { id: number; name: string } }[] =
  await res.json();
const games = new Map(rows.map((row) => [row.uid, row.game]));
games.get("${uids[0]}")${read};`,
    },
  );

const MAIN_GAMES =
  "game_type = (0,2,4,8,9,10,11) & version_parent = null & themes != (42) & (game_status = null | game_status != (5,6,7))";

type ByHand = {
  code: string;
  /** What to know before writing it. */
  note?: string;
  /** Apicalypse has no word for what this code does. */
  only?: "fetch";
  /** What to compare in the two answers, where igdb-kit's holds more than this code gives. */
  // biome-ignore lint/suspicious/noExplicitAny: each example has its own answer
  same?: (kit: any, hand: any) => [unknown, unknown];
};

/** By the name of the example: `fn-` for a function's own, the others stand in a guide. */
export const BY_HAND: Record<string, ByHand> = {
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
const games = await res.json();

console.log(games);`,
  },
  upcoming: {
    code: one("release_dates", "fields date, human, game.name; where date >= ${now}; sort date asc;", {
      before: "const now = Math.floor(Date.now() / 1000);",
      after: `const upcoming: { date?: number }[] = await res.json();

const dates = upcoming.map((r) => r.date && new Date(r.date * 1000));`,
    }),
    same: (kit: { date: number }[], hand) => [kit.map((r) => new Date(r.date * 1000)), hand],
  },
  steam: {
    code: byStoreId(1, ["292030", "570"], ["name", "cover.image_id"], "?.name"),
    same: (kit, hand) => [kit["292030"].name, hand],
  },
  concepts: {
    code: byStoreId(36, ["201930", "204794"], ["name", "game_type", "version_parent"], "?.name"),
    same: (kit, hand) => [kit["201930"].name, hand],
  },
  "time-to-beat": {
    code: one("game_time_to_beats", "fields normally, game_id; where game_id = (1942,1020);", {
      after: `const rows: { game_id: number; normally?: number }[] = await res.json();
const times = new Map(rows.map((row) => [row.game_id, row]));

times.get(1942);`,
    }),
    same: (kit, hand) => [kit["1942"][0].normally, hand.normally],
  },
  "first-dates": {
    code: one(
      "release_dates",
      "fields human, game; where game = (1942,1020) & date != null; sort date asc; limit 500;",
      {
        after: `const rows: { game: number; human: string }[] = await res.json();
const first = new Map<number, string>();
for (const { game, human } of rows)
  if (!first.has(game)) first.set(game, human);`,
      },
    ),
    same: (kit: Record<string, { human: string }[]>, hand: Map<number, string>) => [
      Object.entries(kit).map(([game, [row]]) => [Number(game), row?.human]),
      [...hand].sort(([a], [b]) => a - b),
    ],
  },
  subsidiaries: {
    code: one("companies", "fields name; where parent = 104; sort id asc; limit 500;", {
      after: "const studios = await res.json();",
    }),
    same: (kit, hand) => [kit["104"], hand],
  },
  expand: {
    code: one("platforms", "fields name; where id = (${ids}); limit ${ids.length};", {
      before: `const rows = [{ title: "The Witcher 3", platforms: [48, 6] }]; // from your database

const ids = [...new Set(rows.flatMap((row) => row.platforms))];`,
      after: `const platforms: { id: number; name: string }[] = await res.json();
const byId = new Map(platforms.map((platform) => [platform.id, platform]));
const full = rows.map((row) => ({
  ...row,
  platforms: row.platforms.map((id) => byId.get(id)),
}));

full[0]?.platforms;`,
    }),
    same: (kit, hand) => [kit[0].platforms, hand],
  },
  "fn-NamedFilter.named": {
    code: fetchCode(
      { endpoint: "games", returns: "count" },
      'where platforms.abbreviation = "PS5" | platforms.name = "Nintendo Switch";',
    ),
  },
  "fn-GameFilters.developedBy": {
    note: "IGDB takes up to 25 seconds to filter by the name of a large company",
    code: fetchCode(
      { endpoint: "games", returns: "list" },
      'fields name; where involved_companies.company.name ~ "FromSoftware" & involved_companies.developer = true; sort rating_count desc;',
    ),
  },
  "fn-GameFilters.publishedBy": {
    code: fetchCode(
      { endpoint: "games", returns: "count" },
      `where ${MAIN_GAMES} & involved_companies.company.name ~ "Nintendo" & involved_companies.publisher = true;`,
    ),
  },
  "fn-Query.cache": {
    only: "fetch",
    code: `const kept = new Map<string, { until: number; rows: unknown }>();

async function cached(path: string, body: string, ms: number) {
  const key = \`\${path} \${body}\`;
  const hit = kept.get(key);
  if (hit && hit.until > Date.now()) return hit.rows;
  const res = await fetch(\`https://api.igdb.com/v4/\${path}\`, {
    method: "POST",
    headers: {
      "Client-ID": process.env.TWITCH_CLIENT_ID ?? "",
      Authorization: \`Bearer \${process.env.IGDB_TOKEN}\`,
    },
    body,
  });
  const rows = await res.json();
  kept.set(key, { until: Date.now() + ms, rows });
  return rows;
}

await cached("genres", "fields name; limit 500;", 86_400_000);`,
  },
  "fn-Query.firstOrThrow": {
    code: one("platforms", 'where slug = "ps5"; limit 1;', {
      after: `const [platform] = await res.json();
if (!platform) throw new Error("No platform has this slug");
platform.id;`,
    }),
  },
  "fn-Query.findById": {
    code: several(`
const findGame = async (id: number) => {
  const [game] = await query<{ id: number; name: string }[]>(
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
      after: `const [game] = await res.json();
if (!game) throw new Error("No game has the id 1942");
game.name;`,
    }),
  },
  "fn-Query.findByIds": {
    code: one("games", "fields name; where id = (${ids}); limit ${ids.length};", {
      before: "const ids = [1942, 1020];",
      after: `const rows: { id: number; name: string }[] = await res.json();
// IGDB gives them in its own order.
ids.flatMap((id) => rows.find((row) => row.id === id) ?? []);`,
    }),
  },
  "fn-Query.findBy": {
    code: one("games", "fields name; where version_parent = 1942; sort id asc; limit 500;", {
      after: `const editions = await res.json();
editions[0];`,
    }),
  },
  "fn-Query.linkedBy": {
    code: several(`
type Game = { id: number; name: string; version_title?: string };

const [game] = await query<Game[]>("games", "fields name; where id = 1942;");
const editions = await query<Game[]>(
  "games",
  "fields name, version_title; where version_parent = 1942; sort id asc; limit 500;",
);
const page = game && { ...game, editions };
page?.editions[0];`),
  },
  "fn-Query.withCount": {
    code: one("games", "fields name; where rating >= 90; limit 20;", {
      after: `const rows = await res.json();
const total = Number(res.headers.get("x-count"));
total;
rows.length < total;`,
    }),
  },
  "fn-GamesQuery.findByExternalIds": {
    code: byStoreId(1, ["292030"], ["name"], ""),
  },
  "fn-GamesQuery.popular": {
    code: several(`
const rows = await query<{ game_id: number; value: number }[]>(
  "popularity_primitives",
  "fields game_id, value; where popularity_type = 3; sort value desc; limit 10;",
);
const ids = rows.map((row) => row.game_id);
const games = await query<{ id: number; name: string }[]>(
  "games",
  \`fields name; where id = (\${ids}); limit 10;\`,
);
const [top] = rows.flatMap(({ game_id, value }) => {
  const game = games.find((g) => g.id === game_id);
  return game ? [{ game, value }] : [];
});
top;`),
  },
  "fn-GamesQuery.series": {
    code: several(`
type Member = {
  game: { id: number; name: string; first_release_date?: number };
  collection: { id: number; name: string };
};

const children = await query<{ child_collection: number }[]>(
  "collection_relations",
  "fields child_collection; where parent_collection = 106; limit 500;",
);
const ids = [106, ...children.map((row) => row.child_collection)];
const rows = await query<Member[]>(
  "collection_memberships",
  \`fields collection.name, game.name, game.first_release_date; where collection = (\${ids}); limit 500;\`,
);
const day = (row: Member) => row.game.first_release_date ?? Infinity;
const zelda = rows.sort((a, b) => day(a) - day(b));
zelda[0];`),
    same: (kit, hand) => [
      [kit.game, kit.collection],
      [hand.game, hand.collection],
    ],
  },
  "fn-GamesQuery.catalog": {
    code: one(
      "involved_companies",
      "fields game.name, game.first_release_date; where company = 1012 & developer = true; limit 500;",
      {
        after: `type Game = { id: number; name: string; first_release_date?: number };
const rows: { game: Game }[] = await res.json();
const day = (game: Game) => game.first_release_date ?? Infinity;
const fromSoftware = rows
  .map((row) => row.game)
  .sort((a, b) => day(a) - day(b));
fromSoftware[0];`,
      },
    ),
    same: (kit, hand) => [kit.game.id, hand.id],
  },
  "fn-GameLinkedQuery.findByGames": {
    code: one(
      "release_dates",
      "fields date, platform.name, game; where game = (1942,1020); sort id asc; limit 500;",
      {
        after: `type Row = { id: number; game: number; date?: number; platform: { name: string } };
const rows: Row[] = await res.json();
const dates = Map.groupBy(rows, (row) => row.game);
dates.get(1942)?.[0];`,
      },
    ),
    same: (kit, hand) => [{ ...kit, game: 1942 }, hand],
  },
  "fn-IGDBClient.batch": {
    code: several(`
const [[game], { count: total }] = await Promise.all([
  query<{ id: number; name: string }[]>("games", "fields name; where id = 1942;"),
  query<{ count: number }>("games/count", "where rating >= 90;"),
]);
game;
total;`),
  },
  "fn-IGDBClient.expand": {
    code: several(`
type Game = { id: number; name: string; platforms: number[] };
type Platform = { id: number; name: string };

const [game] = await query<Game[]>("games", "fields name, platforms; where id = 1942;");
const ids = game?.platforms ?? [];
const platforms = await query<Platform[]>(
  "platforms",
  \`fields name; where id = (\${ids}); limit \${ids.length};\`,
);
const byId = new Map(platforms.map((platform) => [platform.id, platform]));
const witcher = { ...game, platforms: ids.map((id) => byId.get(id)) };
witcher.platforms[0];`),
  },
};
