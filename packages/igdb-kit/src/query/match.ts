import { QueryError } from "../core/errors";
import { shown } from "../core/util";
import { type EndpointName, GameType, type Platform } from "../generated/schema";
import type { IdOf } from "./ids";
import { gamesNamed, localizedNamed, readingsOf, titlesNamed, titleWords, worthOf } from "./match-titles";
import { idsOfNames, onGame } from "./on-game";
import { type ExecuteOptions, type GamesQuery, Query, type QueryRunner, type QueryState } from "./query";
import { ranked as searched, type Tables } from "./search-ranked";

/** What `games.match()` looks for. */
export interface MatchInput {
  /** The title as a store or a list writes it: "DARK SOULS™ III", "Pokémon Épée", "NieR:Automata". */
  name: string;
  /**
   * Platforms the game is on, by id (`Platform.PlayStation5`) or by name, abbreviation or
   * alternative name ("PS5", "Nintendo Switch"). Games released on none of them score lower.
   */
  platforms?: IdOf<Platform> | string | readonly (IdOf<Platform> | string)[] | undefined;
  /** The year it came out, on `platforms` when given. Games released in another year score lower. */
  year?: number | undefined;
  /** Lowest score returned, 0 to 1. @defaultValue `0.5` */
  minScore?: number | undefined;
}

/** A candidate of `games.match()`. */
export interface GameMatch<R> {
  /** The game as selected. */
  game: R;
  /**
   * 0 to 1. From 0.9 on, the title is the game's: 1 for its name, 0.98 for its name but for a word
   * that changes nothing ("The", "PS5 Version"), 0.97 for one of its alternative or localized titles,
   * 0.95 for its name without an edition ("GOTY Edition"). Below, the title only looks like it. Times
   * 0.7 when the game is on none of the platforms, 0.9 or 0.6 when it came out a year or more apart,
   * 0.9 when IGDB lacks the platforms or dates, 0.9 for mods, forks and updates.
   */
  score: number;
  /** The title that matched: the game's name, or one of its alternative or localized titles. */
  title: string;
  /** Which of its names the title was matched on. */
  matched: "name" | "alternative_name" | "localized_name";
}

/** The fields scored, read for up to 50 games per block. */
const SCORED = [
  "name",
  "game_type",
  "version_parent",
  "total_rating_count",
  "first_release_date",
  "platforms",
  "release_dates.date",
  "release_dates.platform",
];

/** The fields of a selection read from the scored rows, without another request. */
const READ = new Set([
  "id",
  "name",
  "game_type",
  "version_parent",
  "total_rating_count",
  "first_release_date",
  "platforms",
]);

/** Rows of each read: a proxy that caps `limit` often does at 50. */
const CANDIDATES = 50;

/** Longest `where` that every read repeats. Past it, as for a list of owned games, only the best candidates are filtered. */
const LONGEST_WHERE = 2_000;

/** From this score on, the game is the one: nothing more is asked. */
const SURE = 0.9;

/** What is asked when no game is surely the one. */
const SEARCHED = ["games", "alternative_names", "game_localizations"] as const;

/** Game types that are not products a store sells. */
const NOT_SOLD = new Set<number>([GameType.Mod, GameType.Fork, GameType.Update]);

/** Ranked after other games of the same score, and editions after them: content of another game, or not sold. */
const MINOR = new Set<number>([
  GameType.DLC,
  GameType.Episode,
  GameType.Season,
  GameType.PackAddon,
  ...NOT_SOLD,
]);

interface ScoredGame {
  id: number;
  name?: string;
  game_type?: number;
  version_parent?: number;
  total_rating_count?: number;
  first_release_date?: number;
  platforms?: number[];
  release_dates?: { date?: number; platform?: number }[];
}

interface TitleRow {
  name?: string;
  game?: ScoredGame;
}

interface Candidate {
  game: ScoredGame;
  titles: { title: string; kind: GameMatch<unknown>["matched"] }[];
}

/**
 * @internal Runs `games.match()`: reads the games, alternative names and localized titles that are
 * named as the title and pass `query`'s `where`, in one multiquery that other titles asked for at the
 * same time can share; when none is surely the one, those that hold its words, as `searchAll()` does;
 * then the best candidates with `query`'s fields, unless the scored rows already hold them.
 */
export async function matchGames<R>(
  query: GamesQuery<R>,
  runner: QueryRunner,
  given: string | MatchInput,
  execute: ExecuteOptions,
): Promise<GameMatch<R>[]> {
  const { sort, search, offset, limit = 5 } = query.state;
  if (sort || search !== undefined || offset !== undefined)
    throw new QueryError("match() ranks games by how well they match: remove sort(), search() and offset()");
  const input = typeof given === "string" ? { name: given } : given;
  const { name, year, minScore = 0.5 } = input ?? {};
  if (typeof name !== "string" || name.trim() === "")
    throw new QueryError(
      'match() takes a title, alone or with more: match("Doom"), match({ name: "Doom", year: 1993 })',
    );
  if (year !== undefined && !Number.isInteger(year))
    throw new QueryError(`match(): year must be an integer, got ${shown(year)}`);
  if (typeof minScore !== "number" || !(minScore >= 0 && minScore <= 1))
    throw new QueryError(`match(): minScore must be between 0 and 1, got ${shown(minScore)}`);
  const wanted = input.platforms === undefined ? [] : [input.platforms].flat();
  if (wanted.some((p) => (typeof p === "string" ? p.trim() === "" : !Number.isSafeInteger(p))))
    throw new QueryError("match(): platforms must be ids or non-empty names");
  const names = wanted.filter((p): p is string => typeof p === "string").map((p) => p.trim());
  if (limit === 0) return [];

  const readings = readingsOf(name);
  if (readings.length === 0) return []; // "™"
  const { fields, exclude, written, cacheTtlMs } = query.state;
  const batch = { ...execute, batch: execute.batch ?? true };
  const { where } = await idsOfNames(query, runner, execute);
  // In brackets: it may be an "or".
  const filter = where && where.length <= LONGEST_WHERE ? `(${where})` : undefined;
  const filterOfTitles = filter && onGame(filter);
  /** Whether every game read here passes the `where`: it is short, and a title can say it of its game. */
  const allPass = !where || filterOfTitles !== undefined;
  const candidates = new Map<number, Candidate>();
  const add = (
    game: ScoredGame | undefined,
    title?: string,
    kind?: "alternative_name" | "localized_name",
  ) => {
    // A row of a deleted game has no expanded game.
    if (!game?.name) return;
    let candidate = candidates.get(game.id);
    if (!candidate) {
      candidate = { game, titles: [{ title: game.name, kind: "name" }] };
      candidates.set(game.id, candidate);
    }
    if (title && kind) candidate.titles.push({ title, kind });
  };
  const read = <T>(endpoint: EndpointName, names: string, filter: string | undefined, state: QueryState) => {
    const where = filter === undefined ? names : `(${names}) & ${filter}`;
    return new Query<EndpointName, T>(runner, endpoint, {
      ...state,
      where,
      written: filter !== undefined && written,
      limit: CANDIDATES,
      inPages: true,
      cacheTtlMs,
    }).execute(batch);
  };
  const titled = (endpoint: EndpointName, names: string) =>
    read<TitleRow>(endpoint, names, filterOfTitles, {
      fields: ["name", ...SCORED.map((field) => `game.${field}`)],
    });
  const [platforms, named, alternative, localized] = await Promise.all([
    names.length > 0 ? platformsNamed(names, runner, execute) : [],
    read<ScoredGame>("games", gamesNamed(readings), filter, {
      fields: SCORED,
      sort: { field: "total_rating_count", direction: "desc" },
    }),
    titled("alternative_names", titlesNamed(readings)),
    titled("game_localizations", localizedNamed(readings)),
  ]);
  for (const game of named) add(game);
  for (const row of alternative) add(row.game, row.name, "alternative_name");
  for (const row of localized) add(row.game, row.name, "localized_name");

  const asked = year ?? yearIn(name);
  const onPlatforms = new Set([...wanted.filter((p): p is number => typeof p === "number"), ...platforms]);
  const rank = () =>
    [...candidates.values()]
      .map(({ game, titles }) => {
        let best = { title: game.name as string, kind: "name" as GameMatch<R>["matched"], score: 0 };
        for (const { title, kind } of titles) {
          const score = worthOf(readings, title) * (kind === "name" ? 1 : 0.97);
          if (score > best.score) best = { title, kind, score };
        }
        // "The Settlers (1993) - History Edition" is the title of a game of 2018.
        const released = year === undefined && yearIn(best.title) === asked ? undefined : asked;
        const factor =
          platformFactor(game, onPlatforms) *
          yearFactor(game, year === undefined ? new Set() : onPlatforms, released) *
          (NOT_SOLD.has(game.game_type ?? -1) ? 0.9 : 1);
        return { game, ...best, score: Math.round(best.score * factor * 1000) / 1000 };
      })
      .filter((match) => match.score >= minScore)
      .sort(
        (a, b) =>
          b.score - a.score ||
          Number(MINOR.has(a.game.game_type ?? -1)) - Number(MINOR.has(b.game.game_type ?? -1)) ||
          Number(a.game.version_parent !== undefined) - Number(b.game.version_parent !== undefined) ||
          (b.game.total_rating_count ?? 0) - (a.game.total_rating_count ?? 0) ||
          a.game.id - b.game.id,
      );
  /** The best of them that pass the `where`, `limit` at most, as the query selects them. */
  const selected = async (ranked: ReturnType<typeof rank>): Promise<GameMatch<R>[]> => {
    if (allPass && !exclude?.length && fields.every((field) => READ.has(field)))
      return ranked.slice(0, limit).map(({ game, title, kind, score }) => {
        const picked = fields.flatMap((field) =>
          field in game ? [[field, game[field as keyof ScoredGame]]] : [],
        );
        return {
          game: Object.fromEntries([["id", game.id], ...picked]) as R,
          score,
          title,
          matched: kind,
        };
      });
    // With spares for those the `where` refuses here.
    const best = ranked.slice(0, allPass ? limit : CANDIDATES);
    const games = await query
      .with({ where, lookups: undefined, limit: undefined })
      .findByIds(best.map(({ game }) => game.id))
      .execute(execute);
    const byId = new Map(games.map((game) => [(game as { id: number }).id, game]));
    return best
      .flatMap(({ game, title, kind, score }) => {
        const read = byId.get(game.id);
        return read === undefined ? [] : [{ game: read, score, title, matched: kind }];
      })
      .slice(0, limit);
  };

  const ranked = rank();
  // Where the `where` may refuse some, they are read first: only one that passes is surely the game.
  const passing = allPass ? undefined : await selected(ranked);
  const sure = (passing ?? ranked).some(({ score }) => score >= SURE);
  const words = titleWords(readings.at(-1)?.title ?? "");
  if (sure || words.length === 0) return passing ?? selected(ranked);

  const endpoints = Object.fromEntries(
    SEARCHED.map((endpoint) => [endpoint, new Query(runner, endpoint, { fields: ["name"], cacheTtlMs })]),
  ) as unknown as Tables;
  const hits = await searched(
    endpoints,
    {
      term: words.join(" "),
      words,
      kinds: ["game"],
      select: { game: SCORED },
      limit: CANDIDATES,
      whole: true,
      rows: CANDIDATES,
      where: filter,
      whereOfRows: filterOfTitles,
      whereLeftOut: false, // the last read applies it
      alternativeTitles: true,
    },
    execute,
  );
  for (const hit of hits)
    if (hit.kind === "game")
      add(
        hit.game as ScoredGame,
        hit.alternative_name,
        hit.alternative_name ? "alternative_name" : undefined,
      );
  return selected(rank());
}

/** The year in brackets in a title, which tells games of one name apart: "DOOM (2016)", "天命2（2023）". */
const yearIn = (title: string) =>
  Number(/[([]((?:19|20)\d\d)[)\]]/.exec(title.normalize("NFKC"))?.[1]) || undefined;

/** 1 on one of the platforms, 0.7 on none of them, 0.9 when IGDB lists no platform. */
function platformFactor(game: ScoredGame, platforms: ReadonlySet<number>): number {
  if (platforms.size === 0) return 1;
  const on = [...(game.platforms ?? []), ...(game.release_dates ?? []).flatMap((d) => d.platform ?? [])];
  if (on.length === 0) return 0.9;
  return on.some((platform) => platforms.has(platform)) ? 1 : 0.7;
}

/**
 * 1 when the game came out that year (on the platforms, when it has dates there), 0.9 a year apart
 * or without dates, 0.6 further apart.
 */
function yearFactor(game: ScoredGame, platforms: ReadonlySet<number>, year: number | undefined): number {
  if (year === undefined) return 1;
  const dated = (game.release_dates ?? []).filter((d) => d.date !== undefined);
  const onPlatforms = dated.filter((d) => d.platform !== undefined && platforms.has(d.platform));
  const dates = (onPlatforms.length > 0 ? onPlatforms : dated).map((d) => d.date as number);
  if (dates.length === 0 && game.first_release_date !== undefined) dates.push(game.first_release_date);
  if (dates.length === 0) return 0.9;
  const apart = Math.min(...dates.map((date) => Math.abs(new Date(date * 1000).getUTCFullYear() - year)));
  return apart === 0 ? 1 : apart === 1 ? 0.9 : 0.6;
}

async function platformsNamed(
  names: string[],
  runner: QueryRunner,
  execute: ExecuteOptions,
): Promise<number[]> {
  const { idsNamed } = runner.part("lookups") ?? (await runner.load("lookups", execute.signal));
  return idsNamed(runner, "platforms", names, execute);
}
