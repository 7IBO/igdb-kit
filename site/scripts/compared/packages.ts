// The packages of npm for IGDB that the comparison page runs beside igdb-kit,
// each used as its own README shows it. A package that has a limiter or tries
// again when asked to is asked to.
import { createHash } from "node:crypto";

export type Package = {
  /** The version of the day it was run. */
  version: string;
  /** Its imports and its client. */
  open: string;
  /** Asks for the cover of one game. The page itself holds this code for igdb-kit, `fetch` and igdb-api-node. */
  cover?: string;
  /** Its method that puts several queries in one request, for those that have one: the page counts them. */
  several?: string;
  /**
   * The mistakes of MISTAKES in its own words, one a line and in the same
   * order. `rows` asks for a game, whose first row could be missing.
   */
  rows: string;
  mistakes: string[];
};

/**
 * Thirteen mistakes that are easy to make, and what `fetch` sends for each:
 * IGDB is asked, to see what it answers. `meant` is the request that was meant,
 * where the mistake gets an answer that looks right.
 */
export const MISTAKES: { what: string; path: string; body: string; meant?: string }[] = [
  { what: "a misspelled field", path: "games", body: "fields naem;" },
  { what: "a misspelled field of a relation", path: "games", body: "fields cover.imageid;" },
  { what: "a field IGDB replaced", path: "games", body: "fields name, category; where id = 1942;" },
  { what: "a field left out of the query", path: "games", body: "fields name; where id = 1942;" },
  { what: "a value that can be missing", path: "games/count", body: "where cover = null;" },
  { what: "a number written as a text", path: "games", body: 'fields name; where rating >= "90";' },
  {
    what: "the wrong operator on a list",
    path: "games/count",
    body: "where platforms = 167;",
    meant: "where platforms = (167);",
  },
  { what: "a sort on a relation", path: "games", body: "fields name; sort cover.image_id desc;" },
  { what: "a wrong id", path: "games", body: "fields name; where platforms = (99999);" },
  { what: "a misspelled endpoint", path: "game", body: "fields name;" },
  { what: "a search where IGDB has none", path: "genres", body: 'fields name; search "adventure";' },
  { what: "more than 500 rows", path: "games", body: "fields name; limit 1000;" },
  { what: "a decimal in a filter", path: "games", body: "fields name; where rating >= 89.5;" },
];

export const PACKAGES: Record<string, Package> = {
  "igdb-kit": {
    version: "0.14.0",
    open: `import { and, createIGDB, GameType, Genre, Platform } from "igdb-kit";
const igdb = createIGDB({ clientId: "relay", clientSecret: "relay" });`,
    rows: `const [game] = await igdb.games.select("name", "cover.image_id").limit(1);
if (!game) throw new Error("No game");`,
    mistakes: [
      'await igdb.games.select("naem");',
      'await igdb.games.select("cover.imageid");',
      'await igdb.games.select("category");',
      "game.summary;",
      "game.cover.image_id;",
      'await igdb.games.where((g) => g.rating.gte("90"));',
      "await igdb.games.where((g) => g.platforms.eq(Platform.PlayStation5));",
      'await igdb.games.sort("cover.image_id");',
      "await igdb.games.where((g) => g.platforms.any(99999));",
      'await igdb.game.select("name");',
      'await igdb.genres.search("adventure");',
      "await igdb.games.limit(1000);",
      "await igdb.games.where((g) => g.rating.gte(89.5));",
    ],
  },
  "@liry24/igdb": {
    version: "4.5.2",
    open: `import { arrayOverlaps, createIgdbClient, createRateLimiter, desc, eq, gte } from "@liry24/igdb";
const igdb = createIgdbClient({ clientId: "relay", clientSecret: "relay", rateLimit: createRateLimiter(), retry: 2 });`,
    cover: `const cover = async (id: number) => {
  const [game] = await igdb.query("games").fields("name", "cover.image_id").where((g) => eq(g.id, id));
  return game;
};`,
    several: "igdb.multiquery",
    rows: `const [game] = await igdb.query("games").fields("name", "cover.image_id").limit(1);
if (!game) throw new Error("No game");`,
    mistakes: [
      'await igdb.query("games").fields("naem");',
      'await igdb.query("games").fields("cover.imageid");',
      'await igdb.query("games").fields("category");',
      "game.summary;",
      "game.cover.image_id;",
      'await igdb.query("games").where((g) => gte(g.rating, "90"));',
      'await igdb.query("games").where((g) => eq(g.platforms, 167));',
      'await igdb.query("games").orderBy((g) => desc(g.cover.image_id));',
      'await igdb.query("games").where((g) => arrayOverlaps(g.platforms, [99999]));',
      'await igdb.query("game").fields("name");',
      'await igdb.query("genres").fields("name").search("adventure");',
      'await igdb.query("games").limit(1000);',
      'await igdb.query("games").where((g) => gte(g.rating, 89.5));',
    ],
  },
  "@phalcode/ts-igdb-client": {
    version: "1.0.31",
    open: `import { fields, igdb as client, limit, search, sort, where, whereIn } from "@phalcode/ts-igdb-client";
const igdb = client("relay", "relay");`,
    cover: `const cover = async (id: number) => {
  const { data } = await igdb.request("games").pipe(fields(["name", "cover.image_id"]), where("id", "=", id)).execute();
  return data[0];
};`,
    several: "igdb.multi",
    rows: `const { data } = await igdb.request("games").pipe(fields(["name", "cover.image_id"]), limit(1)).execute();
const [game] = data;
if (!game) throw new Error("No game");`,
    mistakes: [
      'await igdb.request("games").pipe(fields(["naem"])).execute();',
      'await igdb.request("games").pipe(fields(["cover.imageid"])).execute();',
      'await igdb.request("games").pipe(fields(["category"])).execute();',
      "game.summary;",
      "game.cover.image_id;",
      'await igdb.request("games").pipe(fields(["name"]), where("rating", ">=", "90")).execute();',
      'await igdb.request("games").pipe(fields(["name"]), where("platforms", "=", 167)).execute();',
      'await igdb.request("games").pipe(fields(["name"]), sort("cover.image_id", "desc")).execute();',
      'await igdb.request("games").pipe(fields(["name"]), whereIn("platforms", [99999])).execute();',
      'await igdb.request("game").pipe(fields(["name"])).execute();',
      'await igdb.request("genres").pipe(fields(["name"]), search("adventure")).execute();',
      'await igdb.request("games").pipe(fields(["name"]), limit(1000)).execute();',
      'await igdb.request("games").pipe(fields(["name"]), where("rating", ">=", 89.5)).execute();',
    ],
  },
  "@api-wrappers/igdb-wrapper": {
    version: "1.1.1",
    open: `import { IGDBClient } from "@api-wrappers/igdb-wrapper";
const igdb = new IGDBClient({ clientId: "relay", clientSecret: "relay" });`,
    cover: `const cover = async (id: number) => {
  const [game] = await igdb.games
    .query()
    .select((g) => ({ name: g.name, cover: { image_id: g.cover.image_id } }))
    .where((g) => g.id.eq(id))
    .execute();
  return game;
};`,
    several: "igdb.multiQuery",
    rows: `const [game] = await igdb.games
  .query()
  .select((g) => ({ name: g.name, cover: { image_id: g.cover.image_id } }))
  .limit(1)
  .execute();
if (!game) throw new Error("No game");`,
    mistakes: [
      "await igdb.games.query().select((g) => ({ name: g.naem })).execute();",
      "await igdb.games.query().select((g) => ({ cover: g.cover.imageid })).execute();",
      "await igdb.games.query().select((g) => ({ category: g.category })).execute();",
      "game.summary;",
      "game.cover.image_id;",
      'await igdb.games.query().where((g) => g.rating.gte("90")).execute();',
      "await igdb.games.query().where((g) => g.platforms.eq(167)).execute();",
      "await igdb.games.query().sort((g) => g.cover.image_id).execute();",
      "await igdb.games.query().where((g) => g.platforms.in([99999])).execute();",
      "await igdb.game.query().execute();",
      'await igdb.genres.query().search("adventure").execute();',
      "await igdb.games.query().limit(1000).execute();",
      "await igdb.games.query().where((g) => g.rating.gte(89.5)).execute();",
    ],
  },
  "@carlosnc/igdb-sdk": {
    version: "0.1.1",
    open: `import { gameQuery, genreQuery, IGDBClient } from "@carlosnc/igdb-sdk";
const igdb = new IGDBClient({ clientId: "relay", clientSecret: "relay" });`,
    cover: 'const cover = (id: number) => igdb.game.getById(id, "name,cover.image_id");',
    rows: `const [game] = await igdb.game.getGames(gameQuery().fields("name").expand("cover.image_id").limit(1).build());
if (!game) throw new Error("No game");`,
    mistakes: [
      'await igdb.game.getGames(gameQuery().fields("naem").build());',
      'await igdb.game.getGames(gameQuery().expand("cover.imageid").build());',
      'await igdb.game.getGames(gameQuery().fields("category").build());',
      "game.summary;",
      "game.cover.image_id;",
      'await igdb.game.getGames(gameQuery().where("rating", ">=", "90").build());',
      'await igdb.game.getGames(gameQuery().where("platforms", "=", 167).build());',
      'await igdb.game.getGames(gameQuery().sort("cover.image_id", "desc").build());',
      'await igdb.game.getGames(gameQuery().whereIn("platforms", [99999]).build());',
      "await igdb.gam.getGames(gameQuery().build());",
      'await igdb.misc.getGenres(genreQuery().search("adventure").build());',
      "await igdb.game.getGames(gameQuery().limit(1000).build());",
      'await igdb.game.getGames(gameQuery().where("rating", ">=", 89.5).build());',
    ],
  },
  "igdb-api-node": {
    version: "6.0.5",
    // In an ES module of Node.js, its function is the module's `default`.
    open: `import module from "igdb-api-node";
const igdb = module.default;`,
    several: "igdb().multi",
    rows: `const { data } = await igdb().fields(["name", "cover.image_id"]).limit(1).request("/games");
const [game] = data;
if (!game) throw new Error("No game");`,
    mistakes: [
      'await igdb().fields(["naem"]).request("/games");',
      'await igdb().fields(["cover.imageid"]).request("/games");',
      'await igdb().fields(["category"]).request("/games");',
      "game.summary;",
      "game.cover.image_id;",
      `await igdb().where('rating >= "90"').request("/games");`,
      'await igdb().where("platforms = 167").request("/games");',
      'await igdb().sort("cover.image_id", "desc").request("/games");',
      'await igdb().where("platforms = (99999)").request("/games");',
      'await igdb().fields(["name"]).request("/game");',
      'await igdb().fields(["name"]).search("adventure").request("/genres");',
      'await igdb().limit(1000).request("/games");',
      'await igdb().where("rating >= 89.5").request("/games");',
    ],
  },
};

/** Says whether what ran is what is written here: lib/compared.test.ts asks for another run when it is not. */
export const markOf = (what: unknown) =>
  createHash("sha256").update(JSON.stringify(what)).digest("hex").slice(0, 12);
