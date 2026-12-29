import { PayloadTooLargeError, QueryError } from "../core/errors";
import { notAmong, shown } from "../core/util";
import type { Character, Collection, Game, GameType, Platform, Theme } from "../generated/schema";
import type { IdsOf } from "./ids";
import { idsOfNames, onGame } from "./on-game";
import {
  type ExecuteOptions,
  endpointEntity,
  MAX_LIMIT,
  type QueryOf,
  type QueryRunner,
  validatePath,
} from "./query";
import { inIGDBsOrder } from "./search-index";
import { SEARCH_KINDS, type SearchKind } from "./search-kinds";
import { KINDS, ranked, type Search, type Tables } from "./search-ranked";
import { typedWords } from "./search-words";
import type { Task } from "./task";
import type { FieldPath, Prettify, SelectResult } from "./types";
import { type Condition, MAIN_GAME_TYPES, type WhereRoot } from "./where";

interface KindEntities {
  game: Game;
  character: Character;
  collection: Collection;
  platform: Platform;
  theme: Theme;
}

/** Selected paths per kind; a kind without a selection gets its `name`. */
export type SearchSelection = { [K in SearchKind]: string };

/** One result of `searchAll()`, narrowed by `kind`. */
export type SearchHit<
  K extends SearchKind = SearchKind,
  P extends SearchSelection = SearchSelection,
> = K extends SearchKind
  ? Prettify<
      {
        /** What was found; its row is under the same name: `hit.game`. */
        kind: K;
        /** Id of the game, character, collection, platform or theme. */
        id: number;
        /** Its name. */
        name: string;
        /**
         * The other name that answers the term, when `name` does not: an alternative or localized
         * title of a game ("Wiedźmin 3: Dziki Gon"), another name of a character ("White Wolf") or of a
         * platform ("PS5"). When the term takes words of several ("re8 biohazard"), and always with
         * `order: "igdb"`, every other name IGDB indexed, in one string.
         */
        alternative_name?: string;
        /**
         * `alternative_name` when only its other names answer the term. `name` when its name does, alone
         * or with them: "zelda botw" takes a word of each.
         */
        matched: "name" | "alternative_name";
      } & { [Q in K]: SelectResult<KindEntities[K], P[K] | "name"> }
    >
  : never;

export interface SearchAllOptions {
  /** Kinds to return. Default: all of them. */
  kinds?: readonly SearchKind[] | undefined;
  /** Number of hits, 1 to 500. @defaultValue `10` */
  limit?: number | undefined;
  /**
   * Game types to keep, one id or several, or `"all"`. {@link MAIN_GAME_TYPES} leaves out mods,
   * DLCs and the like, and keeps expansions. Fan games are main games in IGDB and cannot be told
   * apart.
   * @defaultValue `MAIN_GAME_TYPES`
   */
  gameTypes?: IdsOf<GameType> | "all" | undefined;
  /**
   * Also keep editions of a game (`version_parent` set, such as a "Complete Edition").
   * @defaultValue `false`
   */
  includeEditions?: boolean | undefined;
  /** Filters the games, as `igdb.games.where()` does: `{ game: (g) => g.platforms.named("Switch") }`. */
  where?: { game?: ((game: WhereRoot<"games">) => Condition) | undefined } | undefined;
  /**
   * `relevance` ranks by how well a name answers the term and by how known the row is, together: a
   * game by its ratings and the people who wait for it. A name equal to the term comes first, unless
   * others are much better known: "souls" gives Dark Souls III before Souls. `igdb` keeps the order
   * of IGDB's `search` endpoint, which finds no unfinished word: the rows added last first (last
   * week's mods before the original), or its own text score once the games are filtered. It can
   * return fewer than `limit` hits, as IGDB still lists rows it deleted.
   * @defaultValue `"relevance"`
   */
  order?: "relevance" | "igdb" | undefined;
  /**
   * Without effect since 0.14: a search no longer reads its rows page by page.
   * @deprecated The games that hold the words are read the best known first, whatever this is.
   */
  maxRows?: number | undefined;
  /**
   * `false` finds games by their name alone, not by their alternative and localized titles
   * ("GTA 5", "Wiedźmin 3", "ウィッチャー"). `"auto"`, the default before 0.14, is the same as `true`.
   * @defaultValue `true`
   */
  alternativeTitles?: boolean | "auto" | undefined;
}

/** `searchAll()`, as declared on the client. */
export type SearchAll = <
  K extends SearchKind = SearchKind,
  PG extends string = never,
  PC extends string = never,
  PS extends string = never,
  PP extends string = never,
  PT extends string = never,
>(
  term: string,
  options?: SearchAllOptions & {
    kinds?: readonly K[] | undefined;
    /**
     * Fields to return for each kind, as paths relative to it: `{ game: ["cover.image_id"] }`. Default:
     * the `name` alone, which every hit has.
     */
    select?: {
      game?: readonly FieldPath<Game, PG>[];
      character?: readonly FieldPath<Character, PC>[];
      collection?: readonly FieldPath<Collection, PS>[];
      platform?: readonly FieldPath<Platform, PP>[];
      theme?: readonly FieldPath<Theme, PT>[];
    };
  },
) => Task<SearchHit<K, { game: PG; character: PC; collection: PS; platform: PP; theme: PT }>[]>;

/** @internal Runs `searchAll()` on the client's endpoints. */
export async function searchAll(
  endpoints: Tables & { search: QueryOf<"search"> },
  runner: QueryRunner,
  term: string,
  options: SearchAllOptions & { select?: Partial<Record<SearchKind, readonly string[]>> } = {},
  execute: ExecuteOptions = {},
): Promise<SearchHit[]> {
  const {
    kinds = SEARCH_KINDS,
    select = {},
    limit = 10,
    gameTypes = MAIN_GAME_TYPES,
    includeEditions = false,
    order = "relevance",
    maxRows = 1,
    alternativeTitles = true,
    where,
  } = options;
  if (typeof term !== "string") throw new QueryError(`searchAll() takes a text, got ${shown(term)}`);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT)
    throw new QueryError(`limit must be an integer between 1 and ${MAX_LIMIT}, got ${shown(limit)}`);
  const wrong = notAmong(SEARCH_KINDS, kinds);
  if (wrong !== undefined)
    throw new QueryError(`kinds must be a list of ${SEARCH_KINDS.join(", ")}, got ${wrong}`);
  const types = typeof gameTypes === "number" ? [gameTypes] : gameTypes;
  if (types !== "all" && !(Array.isArray(types) && types.length > 0 && types.every(Number.isSafeInteger)))
    throw new QueryError(`gameTypes must be "all", a game type id or a non-empty list of them`);
  if (!Number.isInteger(maxRows) || maxRows < 1) throw new QueryError(`maxRows must be a positive integer`);
  if (![true, false, "auto"].includes(alternativeTitles))
    throw new QueryError(`alternativeTitles must be true, false or "auto", got ${shown(alternativeTitles)}`);
  if (where?.game !== undefined && typeof where.game !== "function")
    throw new QueryError(
      `where.game must be a function: where: { game: (g) => g.platforms.named("Switch") }`,
    );
  if (where?.game !== undefined && !kinds.includes("game"))
    throw new QueryError(`where.game filters game hits: add "game" to kinds`);
  for (const kind of kinds) {
    const paths: unknown = select[kind] ?? [];
    if (!Array.isArray(paths))
      throw new QueryError(`searchAll() takes a list of fields as select.${kind}, got ${shown(paths)}`);
    for (const path of paths) validatePath(endpointEntity(KINDS[kind].endpoint), path, false);
  }
  // Checked before an empty text, for which nothing else would read it.
  const games = where?.game && endpoints.games.where(where.game).checked();
  const typed = typedWords(term);
  if (typed.words.length === 0) return [];

  const products = [
    ...(types === "all" ? [] : [`game_type = (${types.join(",")})`]),
    ...(includeEditions ? [] : ["version_parent = null"]),
  ];
  const own = games && (await idsOfNames(games, runner, execute)).where;
  const ownOfRows = own && onGame(own);
  const all = (filters: (string | undefined)[]) =>
    filters.filter((filter) => filter !== undefined).join(" & ") || undefined;
  const search: Search = {
    term,
    ...typed,
    kinds,
    select,
    limit,
    where: all([...products, own && `(${own})`]),
    whereOfRows: all([...products.map(onGame), ownOfRows && `(${ownOfRows})`]),
    whereLeftOut: own !== undefined && ownOfRows === undefined,
    alternativeTitles: alternativeTitles !== false,
  };
  if (order === "igdb") return inIGDBsOrder(endpoints.search, search, execute);
  try {
    return await ranked(endpoints, search, execute, endpoints.search);
  } catch (error) {
    if (!(error instanceof PayloadTooLargeError)) throw error;
    return ranked(endpoints, { ...search, hitsAlone: true }, execute, endpoints.search);
  }
}
