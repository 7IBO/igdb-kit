import type { findBy, findByGames } from "../links/by-game";
import type { expand } from "../links/expand";
import type { Webhooks } from "../webhooks/api";
import type { findByExternalIds } from "./external";
import type { idsNamed, namesToIds, resolveLookups } from "./lookups";
import type { matchGames } from "./match";
import type { popular, popularitySnapshot, weightedPopular } from "./popularity";
import type { ExecuteOptions, QueryRunner } from "./query";
import type { companyCatalog, gameFamily, seriesGames } from "./related";
import type { releases } from "./releases";
import type { removedRows } from "./removed";
import type { searchAll } from "./search-all";
import type { pagesByIds, pagesOfMatches } from "./sync";
import { Task } from "./task";

/**
 * @internal The code of the methods that few pages call, file by file. `igdb-kit` holds it all;
 * `igdb-kit/browser` downloads a file when one of its methods is first called.
 */
export interface Parts {
  byGame: { findBy: typeof findBy; findByGames: typeof findByGames };
  expand: { expand: typeof expand };
  external: { findByExternalIds: typeof findByExternalIds };
  lookups: {
    idsNamed: typeof idsNamed;
    namesToIds: typeof namesToIds;
    resolveLookups: typeof resolveLookups;
  };
  match: { matchGames: typeof matchGames };
  popularity: {
    popular: typeof popular;
    popularitySnapshot: typeof popularitySnapshot;
    weightedPopular: typeof weightedPopular;
  };
  related: {
    companyCatalog: typeof companyCatalog;
    gameFamily: typeof gameFamily;
    seriesGames: typeof seriesGames;
  };
  releases: { releases: typeof releases };
  removed: { removedRows: typeof removedRows };
  searchAll: { searchAll: typeof searchAll };
  sync: { pagesByIds: typeof pagesByIds; pagesOfMatches: typeof pagesOfMatches };
  webhooks: { Webhooks: typeof Webhooks };
}

/**
 * @internal A task run by a function of `Parts`. It gets the arguments through `args`, copied while the
 * code is on its way: a list or an option that the caller changes meanwhile changes nothing. `check` is
 * the task's: it runs before the code is asked for.
 */
export function later<K extends keyof Parts, A extends unknown[], T>(
  runner: QueryRunner,
  name: K,
  args: [...A],
  start: (part: Parts[K], execute: ExecuteOptions, ...args: A) => Promise<T>,
  check?: () => void,
): Task<T> {
  return new Task((execute) => {
    const part = runner.part(name);
    if (part) return start(part, execute, ...args);
    const given = args.map((arg) => copyOf(arg)) as A;
    const options = { ...execute };
    return runner.load(name, options.signal).then((part) => start(part, options, ...given));
  }, check);
}

/** @internal The same for rows read page by page. */
export async function* laterPages<K extends keyof Parts, A extends unknown[], T>(
  runner: QueryRunner,
  name: K,
  signal: AbortSignal | undefined,
  args: [...A],
  start: (part: Parts[K], ...args: A) => AsyncGenerator<T, void, undefined>,
): AsyncGenerator<T, void, undefined> {
  const part = runner.part(name);
  if (part) return yield* start(part, ...args);
  const given = args.map((arg) => copyOf(arg)) as A;
  yield* start(await runner.load(name, signal), ...given);
}

/**
 * A copy of a list, or of an object of options with the lists and the objects it holds. No deeper, as an
 * object can hold itself: a list inside `select` of `searchAll()` stays the caller's.
 */
function copyOf(value: unknown, deeper = true): unknown {
  if (Array.isArray(value)) return [...value];
  if (!value || Object.getPrototypeOf(value) !== Object.prototype) return value;
  if (!deeper) return { ...value };
  return Object.fromEntries(Object.entries(value).map(([key, held]) => [key, copyOf(held, false)]));
}
