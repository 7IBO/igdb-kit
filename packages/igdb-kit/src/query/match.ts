import { QueryError } from "../core/errors";
import { type EndpointName, GameType } from "../generated/schema";
import { gamesNamed, localizedNamed, readingsOf, titlesNamed, titleWords, worthOf } from "./match-titles";
import type { ExecuteOptions, Query, QueryState } from "./query";
import type { MakeQuery } from "./related";
import { ranked as searched, type Tables } from "./search-ranked";

/** What `games.match()` looks for. */
export interface MatchInput {
  /** The title as a store or a list writes it: "DARK SOULS™ III", "Pokémon Épée", "NieR:Automata". */
  name: string;
  /**
   * Platforms the game is on, by id (`Platform.PlayStation5`) or by name, abbreviation or
   * alternative name ("PS5", "Nintendo Switch"). Games released on none of them score lower.
   */
  platforms?: number | string | readonly (number | string)[] | undefined;
  /** The year it came out, on `platforms` when given. Games released in another year score lower. */
  year?: number | undefined;
  /** Lowest score returned, 0 to 1. Default 0.5. */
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
 * named as the title in one multiquery, which other titles asked for at the same time can share; when
 * none is surely the one, those that hold its words, as `searchAll()` does; then the best candidates
 * with `query`'s fields and `where`, unless the scored rows already hold the selection.
 */
export async function matchGames<R>(
  query: Query<"games", R>,
  make: MakeQuery,
  input: MatchInput,
  limit: number,
  platformIds: (names: string[], execute: ExecuteOptions) => Promise<number[]>,
  execute: ExecuteOptions,
): Promise<GameMatch<R>[]> {
  const { name, year, minScore = 0.5 } = input ?? {};
  if (typeof name !== "string" || name.trim() === "")
    throw new QueryError("match(): name must be a non-empty string");
  if (year !== undefined && !Number.isInteger(year))
    throw new QueryError(`match(): year must be an integer, got ${year}`);
  if (typeof minScore !== "number" || !(minScore >= 0 && minScore <= 1))
    throw new QueryError(`match(): minScore must be between 0 and 1, got ${minScore}`);
  const wanted = input.platforms === undefined ? [] : [input.platforms].flat();
  if (wanted.some((p) => (typeof p === "string" ? p.trim() === "" : !Number.isSafeInteger(p))))
    throw new QueryError("match(): platforms must be ids or non-empty names");
  const names = wanted.filter((p): p is string => typeof p === "string").map((p) => p.trim());
  if (limit === 0) return [];

  const readings = readingsOf(name);
  if (readings.length === 0) return []; // "™"
  const { fields, exclude, where, cacheTtlMs } = query.state;
  const batch = { ...execute, batch: execute.batch ?? true };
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
  const read = <T>(endpoint: EndpointName, state: QueryState) =>
    make<T>(endpoint, { ...state, limit: CANDIDATES, cacheTtlMs }).execute(batch);
  const titled = (endpoint: EndpointName, filter: string) =>
    read<TitleRow>(endpoint, { fields: ["name", ...SCORED.map((field) => `game.${field}`)], where: filter });
  const [platforms, named, alternative, localized] = await Promise.all([
    names.length > 0 ? platformIds(names, execute) : [],
    read<ScoredGame>("games", {
      fields: SCORED,
      where: gamesNamed(readings),
      sort: { field: "total_rating_count", direction: "desc" },
    }),
    titled("alternative_names", titlesNamed(readings)),
    titled("game_localizations", localizedNamed(readings)),
  ]);
  for (const game of named) add(game);
  for (const row of alternative) add(row.game, row.name, "alternative_name");
  for (const row of localized) add(row.game, row.name, "localized_name");

  const released = year ?? readings.map(({ title }) => yearIn(title)).find((found) => found !== undefined);
  const onPlatforms = new Set([...wanted.filter((p): p is number => typeof p === "number"), ...platforms]);
  const rank = () =>
    [...candidates.values()]
      .map(({ game, titles }) => {
        let best = { title: game.name as string, kind: "name" as GameMatch<R>["matched"], score: 0 };
        for (const { title, kind } of titles) {
          const score = worthOf(readings, title) * (kind === "name" ? 1 : 0.97);
          if (score > best.score) best = { title, kind, score };
        }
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
  let ranked = rank();
  const words = titleWords(readings.at(-1)?.title ?? "");
  if (!(ranked[0] && ranked[0].score >= SURE) && words.length > 0) {
    const endpoints = Object.fromEntries(
      SEARCHED.map((endpoint) => [endpoint, make(endpoint, { fields: ["name"], cacheTtlMs })]),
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
        where: undefined,
        whereOfRows: undefined,
        whereLeftOut: false,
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
    ranked = rank();
  }

  if (!where && !exclude?.length && fields.every((field) => READ.has(field))) {
    return ranked.slice(0, limit).map(({ game, title, kind, score }) => {
      const picked = fields.flatMap((field) =>
        field in game ? [[field, game[field as keyof ScoredGame]]] : [],
      );
      return { game: Object.fromEntries([["id", game.id], ...picked]) as R, score, title, matched: kind };
    });
  }
  // The query's `where` applies here too, to games found by their other titles: read spares.
  const wantedIds = ranked.slice(0, where ? CANDIDATES : limit).map((match) => match.game.id);
  const games = await query.with({ limit: undefined }).findByIds(wantedIds).execute(execute);
  const byId = new Map(games.map((game) => [(game as { id: number }).id, game]));
  return ranked
    .flatMap(({ game, title, kind, score }) => {
      const read = byId.get(game.id);
      return read === undefined ? [] : [{ game: read, score, title, matched: kind }];
    })
    .slice(0, limit);
}

/** The year at the end of a title, which tells games of one name apart: "DOOM (2016)". */
const yearIn = (title: string) => Number(/\(((?:19|20)\d\d)\)\s*$/.exec(title)?.[1]) || undefined;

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
