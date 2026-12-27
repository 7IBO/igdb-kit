// `searchAll()` by relevance.
import { QueryError } from "../core/errors";
import { type ExecuteOptions, MAX_LIMIT, type Query, type QueryOf, type QueryState } from "./query";
import type { SearchHit } from "./search-all";
import { byOtherNames, readIndex } from "./search-index";
import type { SearchKind } from "./search-kinds";
import {
  type Answers,
  answersTo,
  beforeAnd,
  EXACT,
  holdsInOrder,
  holdsInOrderAnyAccent,
  holdsWords,
  isWord,
  sent,
  type Typed,
} from "./search-words";

/** The options of `searchAll()` once checked, with their defaults. */
export interface Search extends Typed {
  term: string;
  kinds: readonly SearchKind[];
  select: Partial<Record<SearchKind, readonly string[]>>;
  limit: number;
  /**
   * The filter of the games: their types, their editions, and `where.game` with its names as ids. In
   * brackets when it is an "or": others are joined to it.
   */
  where: string | undefined;
  /** The same as a row that points to a game says it, such as a title. */
  whereOfRows: string | undefined;
  /** Whether `whereOfRows` is without `where.game`, which only the games can answer. */
  whereLeftOut: boolean;
  alternativeTitles: boolean;
  /** Whether the last word is whole: nobody is typing a store's title. */
  whole?: boolean;
  /** Rows of each read. Default: as many as IGDB returns. */
  rows?: number;
  /** Reads the selections for the hits alone, whatever they weigh: they were too much for every row ranked. */
  hitsAlone?: boolean;
}

/** The endpoints a ranked search reads. */
type Table =
  | "games"
  | "characters"
  | "collections"
  | "platforms"
  | "themes"
  | "alternative_names"
  | "game_localizations";

/** The same on the client. */
export type Tables = { [N in Table]: QueryOf<N> };

/** @internal A row of any kind, with what ranks it. */
export interface Row {
  id: number;
  name?: string;
  total_rating_count?: number;
  hypes?: number;
  mug_shot?: unknown;
  games?: readonly Row[];
  akas?: readonly string[];
  abbreviation?: string;
  alternative_name?: string;
}

/** An alternative or localized title. */
interface TitleRow {
  name?: string;
  game?: Row;
}

interface Kind {
  endpoint: Table;
  /** The rows to read, all of a small table when there is no filter. */
  where?: (words: readonly string[], and?: string) => string;
  /** The field to read the best known first by. */
  sort?: string;
  /** What is read to rank a row, beside its name. */
  rankedBy: readonly string[];
  /**
   * How known a row is, in ratings. IGDB counts them for games alone: the other kinds are set against
   * the games found beside them.
   */
  fame: (row: Row) => number;
  /** Its other names, when they are on the row itself. */
  otherNames?: (row: Row) => readonly (string | undefined)[];
}

/** From this many ratings on, people know a game. */
const KNOWN = 20;
/** What each game people know adds to the fame of its series and of its characters. */
const PER_GAME = 30;
const ofGames = ({ games = [] }: Row) =>
  PER_GAME * games.filter((game) => (game.total_rating_count ?? 0) >= KNOWN).length;

/** @internal */
export const KINDS: Readonly<Record<SearchKind, Kind>> = {
  game: {
    endpoint: "games",
    where: holdsWords,
    sort: "total_rating_count",
    rankedBy: ["total_rating_count", "hypes"],
    fame: (row) => (row.total_rating_count ?? 0) + (row.hypes ?? 0),
  },
  character: {
    endpoint: "characters",
    // IGDB takes no filter on the text of `akas`: the 240 characters that have some are all read.
    where: (words, and) => `(${holdsWords(words, and)}) | akas != null`,
    sort: "mug_shot",
    rankedBy: ["akas", "mug_shot", "games.total_rating_count"],
    // IGDB leaves most games of the best known out, and has a picture of them: 460 characters.
    fame: (row) => (row.mug_shot === undefined ? ofGames(row) : 500),
    otherNames: (row) => row.akas ?? [],
  },
  collection: {
    endpoint: "collections",
    where: holdsWords,
    rankedBy: ["games.total_rating_count"],
    fame: ofGames,
  },
  platform: {
    endpoint: "platforms",
    rankedBy: ["abbreviation", "alternative_name"],
    fame: () => 1000,
    otherNames: (row) => [row.abbreviation, ...(row.alternative_name?.split(/[,;/]/) ?? [])],
  },
  theme: { endpoint: "themes", rankedBy: [], fame: () => 1000 },
};

/** Titles read per request, more when `limit` is: IGDB cannot sort them by their games. */
const TITLES = 100;
/** Another name counts for less than the name. */
const OTHER_NAME = -1;
/** From this `limit` on, one hit is a row whose name is the term, however little known. */
const ROOM_FOR_EXACT = 5;
/**
 * Relations that a selection can cross in all for every row ranked: `involved_companies.company.name`
 * crosses two. Beyond, the hits alone are read again.
 */
const LIGHT = 5;
/** Hits read again beyond `limit`, when some may not pass `where.game`. */
const SPARES = 50;

interface Found {
  kind: SearchKind;
  row: Row;
  score: number;
  /** Whether one of its names is the term. */
  exact: boolean;
  /** The other name that answers the term, when its name does not. */
  otherName: string | undefined;
}

/**
 * @internal Hits by relevance: one multiquery, and another for the fields of a heavy selection. IGDB's
 * own `index` is asked when no name holds every word.
 */
export async function ranked(
  endpoints: Tables,
  search: Search,
  execute: ExecuteOptions,
  index?: QueryOf<"search">,
): Promise<SearchHit[]> {
  const { words, and, kinds, select, limit, where, whereOfRows, whereLeftOut, alternativeTitles } = search;
  const rowsRead = search.rows ?? MAX_LIMIT;
  const batch = { ...execute, batch: execute.batch ?? true };
  // Titles and IGDB's index can hold games that `where.game` refuses: the hits are read again with it.
  const unfiltered = whereLeftOut && alternativeTitles;
  const readAgain = (kind: SearchKind) =>
    isHeavy(select[kind] ?? [], search.hitsAlone) || (kind === "game" && unfiltered);
  const selected = (kind: SearchKind) => [...new Set(["name", ...(select[kind] ?? [])])];
  const fieldsOf = (kind: SearchKind) => {
    const asked = readAgain(kind) ? ["name"] : selected(kind);
    return [...new Set([...asked, ...KINDS[kind].rankedBy])];
  };

  const before = beforeAnd(words);

  const found = new Map<string, Found>();
  /** Keeps a row for what one of its names is worth, or a better one. */
  const keep = (kind: SearchKind, row: Row, worth: number | undefined, penalty = 0, otherName?: string) => {
    if (worth === undefined) return false;
    const key = `${kind} ${row.id}`;
    const score = Math.log(1 + KINDS[kind].fame(row)) + worth + penalty;
    if (score > (found.get(key)?.score ?? -Infinity))
      found.set(key, { kind, row, score, exact: worth >= EXACT, otherName });
    return true;
  };
  const comparisons = answersTo(search, search.whole);
  const add = (kind: SearchKind, row: Row, otherNames: readonly (string | undefined)[]) => {
    for (const answers of comparisons) {
      const byName = keep(kind, row, answers(row.name));
      for (const name of otherNames)
        keep(kind, row, answers(name), OTHER_NAME, byName ? undefined : name?.trim());
    }
  };

  const table = <T>(name: Table) => endpoints[name] as Query<Table, unknown> as Query<Table, T>;
  const read = <T>(name: Table, state: QueryState, ...filters: (string | undefined)[]) => {
    const where = filters.filter((filter) => filter !== undefined).join(" & ") || undefined;
    return table<T>(name)
      .with({ limit: rowsRead, ...state, where, inPages: true })
      .execute(batch);
  };
  // Kept in this order, whichever answers first: two names worth the same give the same hit every time.
  const reads = await Promise.all(
    kinds.flatMap((kind) => {
      const { endpoint, where: holds, sort, otherNames } = KINDS[kind];
      const fields = fieldsOf(kind);
      const state: QueryState = { fields, sort: sort ? { field: sort, direction: "desc" } : undefined };
      const rows = async (names: string | undefined) => {
        const rows = await read<Row>(endpoint, state, names, kind === "game" ? where : undefined);
        return () => {
          for (const row of rows) add(kind, row, otherNames?.(row) ?? []);
        };
      };
      if (kind !== "game") return [rows(holds?.(before, and))];

      const titles = async (from: Table, ...filters: string[]) => {
        const state = {
          fields: ["name", ...fields.map((field) => `game.${field}`)],
          limit: Math.min(Math.max(TITLES, limit), rowsRead),
        };
        const rows = await read<TitleRow>(from, state, ...filters, whereOfRows);
        return () => {
          for (const { name, game } of rows) if (game) add("game", game, [name]); // none on the title of a deleted game
        };
      };
      // The words before an "and" can be in too many names: those that hold it are read apart.
      const texts = before === words ? [words] : [before, words];
      return [
        ...texts.map((text) => rows(holdsWords(text, and))),
        // One word can be in more than 500 names, and the game it names past the best known of them.
        ...(words.length === 1 ? [rows(isWord(words[0] as string))] : []),
        ...(alternativeTitles
          ? [
              ...texts.map((text) => titles("alternative_names", holdsInOrder(text, and))),
              // Those of the games people know, that the others could hide.
              titles(
                "alternative_names",
                holdsInOrderAnyAccent(before, and),
                `game.total_rating_count >= ${KNOWN}`,
              ),
              titles("game_localizations", holdsInOrderAnyAccent(before, and)),
            ]
          : []),
      ];
    }),
  );
  for (const keepAll of reads) keepAll();
  if (index && found.size === 0 && before.length > 1 && alternativeTitles) {
    // No name holds every word, but those of one game may together: "zelda botw".
    const answers = comparisons.at(-1) as Answers;
    const typed = { ...search, term: sent(before).join(" ") };
    const rows = await readIndex(index, typed, fieldsOf, rowsRead, execute).catch(noIndex);
    for (const indexed of rows) {
      const { kind, row, name, otherNames = "" } = indexed;
      const others = byOtherNames(answers, indexed);
      keep(kind, row, answers(`${name} ${otherNames}`), others === undefined ? 0 : OTHER_NAME, others);
    }
  }

  const order = [...found.values()].sort(
    (a, b) =>
      b.score - a.score || (a.row.name ?? "").length - (b.row.name ?? "").length || a.row.id - b.row.id,
  );
  const exact = order.findIndex((hit) => hit.exact);
  if (limit >= ROOM_FOR_EXACT && exact >= limit) order.splice(limit - 1, 0, ...order.splice(exact, 1));

  const best = order.slice(0, unfiltered ? limit + SPARES : limit);
  const again = new Map<SearchKind, Map<number, Row>>();
  await Promise.all(
    kinds.filter(readAgain).map(async (kind) => {
      const rows = await table<Row>(KINDS[kind].endpoint)
        .with({ fields: selected(kind), where: kind === "game" && unfiltered ? where : undefined })
        .findByIds(best.filter((hit) => hit.kind === kind).map((hit) => hit.row.id))
        .execute(batch);
      again.set(kind, new Map(rows.map((row) => [row.id, row])));
    }),
  );
  return best
    .flatMap(({ kind, row: read, otherName }) => {
      const row = again.has(kind) ? again.get(kind)?.get(read.id) : only(selected(kind), read);
      if (!row) return [];
      return [
        {
          kind,
          id: row.id,
          name: row.name ?? "",
          ...(otherName === undefined ? {} : { alternative_name: otherName }),
          matched: otherName === undefined ? "name" : "alternative_name",
          [kind]: row,
        } as SearchHit,
      ];
    })
    .slice(0, limit);
}

/** A proxy that keeps `search` to itself: a text that no name holds finds nothing. */
function noIndex(error: unknown): [] {
  if (error instanceof QueryError && error.status === 404) return [];
  throw error;
}

/** The field a path starts from: `games` for `games.name`. */
const root = (path: string) => path.split(".", 1)[0] as string;

/**
 * Whether the selection is better read for the hits alone, by another request, than for the hundreds
 * of rows ranked. So are the games of a series: the ranking reads their ratings.
 */
function isHeavy(paths: readonly string[], hitsAlone = false): boolean {
  const crossed = paths.reduce((total, path) => total + path.split(".").length - 1, 0);
  return (
    crossed > LIGHT ||
    (hitsAlone && paths.length > 0) ||
    paths.some((path) => path.endsWith("*") || root(path) === "games")
  );
}

/** The row without the fields that only ranked it. */
function only(paths: readonly string[], row: Row): Row {
  const kept = new Set(["id", ...paths.map(root)]);
  return Object.fromEntries(Object.entries(row).filter(([field]) => kept.has(field))) as unknown as Row;
}
