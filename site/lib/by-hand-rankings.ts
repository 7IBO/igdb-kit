// The release calendar and the rankings, as they are written without igdb-kit
// (lib/by-hand.ts): several requests, or many rows for a game. A test runs them
// beside igdb-kit's on rows that part a careless code from a right one.
// biome-ignore-all lint/suspicious/noTemplateCurlyInString: the code shown fills its own strings
import { type ByHand, MAIN_GAMES, one, several } from "./hand-code";

/** The same filter on the game of a date, on lines that a screen holds. */
const ITS_MAIN_GAMES = MAIN_GAMES.replace(/(?<=^|& |\(|\| )(?=[a-z])/g, "game.").replace(
  / & (?=game\.version_parent|\()/g,
  "\n      & ",
);

/** The games of January 2027, one entry each: `fields` and `where` are those of the game. */
const january = (fields: string[], where: string, type: string, read: string): ByHand => ({
  note: "IGDB gives 500 rows at most. igdb-kit reads the next ones too, and keeps every date of a game",
  rows: "One row for each platform and region: a game can be there several times",
  code: one(
    "release_dates",
    `
    fields date, date_format, human, ${fields.map((field) => `game.${field}`).join(", ")};
    where date >= \${from} & date < \${to} & date_format = (0,1) & status != (4,5)
      & ${where};
    sort date asc;
    limit 500;
  `,
    {
      before: `const from = Date.UTC(2027, 0, 1) / 1000;
const to = Date.UTC(2027, 1, 1) / 1000;
// For a month: the dates known by their day (date_format 0) or by their month (1).
// 2 is a year, 3 to 6 a quarter. status: 4 is a game taken offline, 5 a cancelled one.`,
      after: `type Release = {
  date: number;
  date_format: number;
  human: string;
  game: ${type};
};
// A game has a row for each platform and region: its first day counts, else its month.
const rows = ((await res.json()) as Release[]).sort(
  (a, b) => a.date_format - b.date_format,
);
const games = new Map<number, Release>();
for (const row of rows) if (!games.has(row.game.id)) games.set(row.game.id, row);
// IGDB dates a month from its first day.
const january = [...games.values()].sort((a, b) => a.date - b.date);
${read}`,
    },
  ),
  same: (kit, hand) => {
    type Shown = { game: { id: number }; human: string };
    const said = ({ game, human }: Shown) => ({ game, human });
    return [
      kit.january.map(({ game, release }: { game: Shown["game"]; release: Shown }) =>
        said({ game, human: release.human }),
      ),
      hand.january.map(said),
    ];
  },
});

type Ranked = {
  game: { id: number };
  value?: number;
  score?: number;
  values?: Record<number, number | null>;
};
/**
 * The values in their order, then the games: those of one value come by id with
 * igdb-kit, as IGDB has them by hand. A measure without the game is null, or not there.
 */
const ranked = (given: Ranked | Ranked[]) => {
  const rows = [given].flat().map(({ game, value, score, values = {} }) => ({
    game,
    value: value ?? score?.toFixed(12),
    values: Object.fromEntries(Object.entries(values).filter(([, its]) => its !== null)),
  }));
  return {
    order: rows.map(({ value }) => value),
    games: [...rows].sort((a, b) => Number(b.value) - Number(a.value) || a.game.id - b.game.id),
  };
};

/** The games with the best score over several measures, each with its weight. */
const weighted = (weights: string, of: string, limit: number, name: string, read: string): ByHand => ({
  only: "fetch",
  note: "A game below the first 500 of every measure is not seen. igdb-kit reads on, up to 5,000 of each, while one could enter the list",
  code: several(`
type Row = { game_id: number; popularity_type: number; value: number };
const weights: Record<number, number> = ${weights}; // ${of}
const types = Object.keys(weights).map(Number);

const first = await Promise.all(
  types.map((type) =>
    ask<Row[]>(
      "popularity_primitives",
      \`fields game_id, popularity_type, value;
       where popularity_type = \${type}; sort value desc; limit 500;\`,
    ),
  ),
);
// Each measure has its own scale: its first game counts for 1.
const best = new Map(types.map((type, i) => [type, first[i]?.[0]?.value || 1]));

// A game among the first of one measure can have a value in the others, further down.
const seen = [...new Set(first.flat().map((row) => row.game_id))];
const scores = new Map<number, { score: number; values: Record<number, number> }>();
const size = Math.floor(500 / types.length);
for (let i = 0; i < seen.length; i += size) {
  const rows = await ask<Row[]>(
    "popularity_primitives",
    \`fields game_id, popularity_type, value;
     where popularity_type = (\${types}) & game_id = (\${seen.slice(i, i + size)});
     limit 500;\`,
  );
  for (const { game_id, popularity_type: type, value } of rows) {
    const { score, values } = scores.get(game_id) ?? { score: 0, values: {} };
    scores.set(game_id, {
      score: score + ((weights[type] ?? 0) * value) / (best.get(type) ?? 1),
      values: { ...values, [type]: value },
    });
  }
}

const ranked = [...scores].sort(([, a], [, b]) => b.score - a.score).slice(0, 500);
const games = await ask<{ id: number; name: string }[]>(
  "games",
  \`fields name; where id = (\${ranked.map(([id]) => id)}); limit 500;\`,
);
const byId = new Map(games.map((game) => [game.id, game]));
const ${name} = ranked
  .flatMap(([id, scored]) => {
    const game = byId.get(id);
    return game ? [{ game, ...scored }] : [];
  })
  .slice(0, ${limit});${read}`),
  same: (kit, hand) => [ranked(kit[name.replace(/\W/g, "")]), ranked(hand[name.replace(/\W/g, "")])],
});

export const RANKINGS: Record<string, ByHand> = {
  releases: january(
    ["name", "slug", "cover.image_id"],
    "game.hypes >= 5",
    "{ id: number; name: string; slug: string; cover?: { image_id: string } }",
    "january[0]?.game.name;",
  ),
  "fn-GamesQuery.releases": january(
    ["name"],
    `platform = 167 & ${ITS_MAIN_GAMES}`,
    "{ id: number; name: string }",
    "january[0];",
  ),
  "fn-GamesQuery.popular": {
    only: "fetch",
    code: several(`
// Twenty for ten: a game that IGDB has deleted can keep its row.
const rows = await ask<{ game_id: number; value: number }[]>(
  "popularity_primitives",
  "fields game_id, value; where popularity_type = 3; sort value desc; limit 20;",
);
const games = await ask<{ id: number; name: string }[]>(
  "games",
  \`fields name; where id = (\${rows.map((row) => row.game_id)}); limit 20;\`,
);
const trending = rows
  .flatMap(({ game_id, value }) => {
    const game = games.find((g) => g.id === game_id);
    return game ? [{ game, value }] : [];
  })
  .slice(0, 10);
trending[0];`),
  },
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
  awaited: {
    only: "fetch",
    code: several(`
type Game = { id: number; name: string; first_release_date: number };
const now = Math.floor(Date.now() / 1000);
const found: { game: Game; value: number }[] = [];
// The most wanted games, 500 at a time: most of the first ones are out.
for (let offset = 0; found.length < 20; offset += 500) {
  const rows = await ask<{ game_id: number; value: number }[]>(
    "popularity_primitives",
    \`fields game_id, value; where popularity_type = 2;
     sort value desc; limit 500; offset \${offset};\`,
  );
  if (!rows.length) break;
  const games = await ask<Game[]>(
    "games",
    \`fields name, first_release_date;
     where id = (\${rows.map((row) => row.game_id)}) & first_release_date > \${now};
     limit 500;\`,
  );
  const byId = new Map(games.map((game) => [game.id, game]));
  for (const { game_id, value } of rows) {
    const game = byId.get(game_id);
    if (game) found.push({ game, value });
  }
}
const awaited = found.slice(0, 20);`),
    same: (kit, hand) => [ranked(kit.awaited), ranked(hand.awaited)],
  },
  weighted: weighted("{ 3: 0.5, 34: 0.5 }", "playing, hours watched on Twitch", 20, "top", ""),
  "fn-GamesQuery.weightedPopular": weighted(
    "{ 2: 0.6, 3: 0.4 }",
    "want to play, playing",
    10,
    "[top]",
    "\ntop;",
  ),
};
