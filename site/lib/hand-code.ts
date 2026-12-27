// What the codes without igdb-kit are made of (lib/by-hand.ts): one request or
// several, then what reads the answer.
// biome-ignore-all lint/suspicious/noTemplateCurlyInString: the code shown fills its own strings
import { fetchCode } from "./code";

/** One request, then what reads its answer; `query` holds `${…}` when an earlier line gives a part of it. */
export function one(path: string, query: string, { before = "", after = "" } = {}) {
  const lines = fetchCode({ endpoint: path, returns: "list" }, "", "", `\`${query}\``).split("\n");
  return [before, [...lines.slice(0, -1), after].join("\n")].filter(Boolean).join("\n\n");
}
/** Several requests: the call is written once, as a function. */
export const several = (code: string) => `async function ask<T>(path: string, body: string): Promise<T> {
  const res = await fetch(\`https://api.igdb.com/v4/\${path}\`, {
    method: "POST",
    headers: {
      "Client-ID": process.env.TWITCH_CLIENT_ID ?? "",
      Authorization: \`Bearer \${process.env.IGDB_TOKEN}\`,
    },
    body,
  });
  if (!res.ok) throw new Error(\`IGDB answered \${res.status}\`);
  return res.json() as Promise<T>;
}

${code.trim()}`;

/** The games of some store ids, with the fields asked, then the one read at the end. */
export const byStoreId = (source: number, uids: string[], fields: string[], read = "") =>
  one(
    "external_games",
    `fields uid, ${fields.map((f) => `game.${f}`).join(", ")}; where external_game_source = ${source} & uid = (${uids.map((uid) => `"${uid}"`).join(",")}); sort id asc; limit 500;`,
    {
      after: `type Game = { id: number; name: string };
const rows = (await res.json()) as { uid: string; game?: Game }[];
const games = new Map<string, Game>();
// One store id can have several rows.
for (const { uid, game } of rows)
  if (game && !games.has(uid)) games.set(uid, game);
games.get("${uids[0]}")${read};`,
    },
  );

/** The rows of the reader's own, with their platforms in place of their ids. */
export const expanded = (name: string, read: string) =>
  one("platforms", "fields name; where id = (${ids}); limit ${ids.length};", {
    before: `// From your own database:
const rows = [{ title: "The Witcher 3", platforms: [48, 6] }];

const ids = [...new Set(rows.flatMap((row) => row.platforms))];`,
    after: `const platforms = (await res.json()) as { id: number; name: string }[];
const byId = new Map(platforms.map((platform) => [platform.id, platform]));
const ${name} = rows.map((row) => ({
  ...row,
  platforms: row.platforms.flatMap((id) => byId.get(id) ?? []),
}));
${read};`,
  });

/** What a company's name asks for first: IGDB takes up to 25 seconds to filter games by it. */
export const idsOf = (company: string) => `const companies = await ask<{ id: number }[]>(
  "companies",
  'fields id; where name ~ "${company}"; limit 500;',
);
const ids = companies.map((company) => company.id);`;

/** A request that gives up after a while. */
export const inFiveSeconds = (query: string) =>
  fetchCode({ endpoint: "games", returns: "list" }, query).replace(
    /^\}\);/m,
    "  signal: AbortSignal.timeout(5_000),\n});",
  );
/** The answers of a multiquery, each read by its name. */
export const readAnswers = `type Answer = {
  name: string;
  result?: { id: number; name: string }[];
  count?: number;
};
const answers = (await res.json()) as Answer[];
const read = (name: string) => answers.find((answer) => answer.name === name);`;

/** Every game tied to one, then the lines that read them. */
export const family = (read = "") => ({
  note: MORE,
  code: one(
    "multiquery",
    `
    query games "game" {
      fields name, cover.image_id, game_type.type,
        parent_game, version_parent, version_title,
        bundles.name, bundles.cover.image_id, bundles.first_release_date;
      where id = 1942;
    };
    query games "editions" {
      fields name, cover.image_id, first_release_date;
      where version_parent = 1942;
      limit 500;
    };
    query games "children" {
      fields name, cover.image_id, first_release_date, game_type.type;
      where parent_game = 1942 & version_parent != 1942;
      limit 500;
    };
    query games "contents" {
      fields name, cover.image_id, first_release_date;
      where bundles = (1942);
      limit 500;
    };
    query collection_memberships "members" {
      fields type, collection.name, game.name, game.cover.image_id, game.first_release_date;
      where collection.games = (1942);
      sort type asc;
      limit 500;
    };
  `,
    {
      after: `type Game = {
  id: number;
  name: string;
  first_release_date?: number;
  game_type?: { type: string };
  parent_game?: number;
  version_parent?: number;
  version_title?: string;
  bundles?: Game[];
};
type Member = {
  type?: number;
  collection: { id: number; name: string };
  game: Game;
};
type Series = {
  collection: Member["collection"];
  games: { game: Game; spinoff: boolean }[];
};
const answers = (await res.json()) as { name: string; result?: unknown[] }[];
const read = <T = Game>(name: string) =>
  (answers.find((answer) => answer.name === name)?.result ?? []) as T[];
const day = (game: Game) => game.first_release_date ?? Infinity;
const byDay = (a: Game, b: Game) => day(a) - day(b) || a.id - b.id;

const [game] = read("game");
const edition = game?.version_parent && {
  id: game.version_parent,
  relation: "Edition",
  title: game.version_title ?? null,
};
const other = game?.parent_game && {
  id: game.parent_game,
  relation: game.game_type?.type,
  title: null,
};

const series = new Map<number, Series>();
for (const { type, collection, game } of read<Member>("members")) {
  const games = series.get(collection.id)?.games ?? [];
  series.set(collection.id, { collection, games });
  // A game can be there twice, the second time as a spin-off (2).
  if (!games.some((member) => member.game.id === game.id))
    games.push({ game, spinoff: type === 2 });
}
for (const { games } of series.values())
  games.sort((a, b) => byDay(a.game, b.game));

const family = game && {
  game,
  parent: edition || other || null,
  editions: read("editions").sort(byDay),
  children: read("children")
    .sort(byDay)
    .map((game) => ({ game, relation: game.game_type?.type })),
  bundles: (game.bundles ?? []).sort(byDay),
  contents: read("contents").sort(byDay),
  series: [...series.values()],
};

${read}`.trim(),
    },
  ),
  same: (kit: Names, hand: Names): [unknown, unknown] => [alike(kit.family), alike(hand.family)],
});
type Tied = { id: number; name: string; cover?: object };
type Family = {
  game: Tied;
  parent: { relation: string } | null;
  children: { game: Tied; relation: string }[];
  series: { collection: { id: number }; games: { game: Tied; spinoff: boolean }[] }[];
} & Record<"editions" | "bundles" | "contents", Tied[]>;
/** igdb-kit's word for one of IGDB's: "dlc" for "DLC", "pack" for "Pack / Addon". */
export const word = (its: string) => its.toLowerCase().replace(/ \/.*/, "").replaceAll(" ", "_");
/** The fields both select, in igdb-kit's words. */
function alike(all: Family) {
  const own = ({ id, name, cover }: Tied) => ({ id, name, cover });
  return {
    game: own(all.game),
    parent: all.parent && { ...all.parent, relation: word(all.parent.relation) },
    editions: all.editions.map(own),
    children: all.children.map(({ game, relation }) => ({ game: own(game), relation: word(relation) })),
    bundles: all.bundles.map(own),
    contents: all.contents.map(own),
    series: all.series
      .map(({ collection, games }) => ({
        collection,
        games: games.map(({ game, spinoff }) => ({ game: own(game), spinoff })),
      }))
      .sort((a, b) => a.collection.id - b.collection.id),
  };
}

/** An answer kept for as long as said, and shared by who asks for it meanwhile. */
export const caching = (call: string) => ({
  only: "fetch" as const,
  note: "What nobody asks for again stays in memory. igdb-kit keeps 1,000 answers at most, 50 MB in all",
  code: `const kept = new Map<string, { until: number; rows: Promise<unknown> }>();

function cached(path: string, body: string, ms: number) {
  const key = \`\${path} \${body}\`;
  const hit = kept.get(key);
  if (hit && hit.until > Date.now()) return hit.rows;
  const rows = ask(path, body);
  kept.set(key, { until: Date.now() + ms, rows });
  rows.catch(() => kept.delete(key)); // an error is not kept
  return rows;
}

async function ask(path: string, body: string): Promise<unknown> {
  const res = await fetch(\`https://api.igdb.com/v4/\${path}\`, {
    method: "POST",
    headers: {
      "Client-ID": process.env.TWITCH_CLIENT_ID ?? "",
      Authorization: \`Bearer \${process.env.IGDB_TOKEN}\`,
    },
    body,
  });
  if (!res.ok) throw new Error(\`IGDB answered \${res.status}\`);
  return res.json();
}

${call}`,
});

export const MAIN_GAMES =
  "game_type = (0,2,4,8,9,10,11) & version_parent = null & themes != (42) & (game_status = null | game_status != (5,6,7))";
export const MORE = "IGDB gives 500 rows at most. igdb-kit reads the next ones too";
export const WORDS =
  "IGDB has no game type for an edition. Its words are for display, such as Pack / Addon. igdb-kit's are ones TypeScript knows: edition, pack, dlc";
/** A list of ids that an earlier line makes can have none. */
export const NONE = "IGDB refuses an empty list. igdb-kit sends nothing then";

/** The variables a code names, by their name, and `value`, what it ends on. */
// biome-ignore lint/suspicious/noExplicitAny: each example has its own
type Names = any;
export type ByHand = {
  code: string;
  /** Said under it. */
  note?: string;
  /** Said under Apicalypse, where IGDB's rows are not one for each result. */
  rows?: string;
  /** Apicalypse has no word for what this code does, or its text would be right for a day only. */
  only?: "fetch";
  /** What to compare, where the two codes hold the same answer in another shape. */
  same?: (kit: Names, hand: Names) => [unknown, unknown];
};
/** A Map in the order of its ids. */
export const byId = <T>(map: Map<number, T>) => [...map].sort(([a], [b]) => a - b);
