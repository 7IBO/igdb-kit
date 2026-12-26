import type { findBy, findByGames } from "../links/by-game";
import type { expand } from "../links/expand";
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
}

/**
 * @internal A task run by a function of `Parts`. It gets the arguments through `args`, so that a list
 * changed after the call, while the code is on its way, changes nothing.
 */
export function later<K extends keyof Parts, A extends unknown[], T>(
  runner: QueryRunner,
  name: K,
  args: [...A],
  start: (part: Parts[K], execute: ExecuteOptions, ...args: A) => Promise<T>,
): Task<T> {
  return new Task((execute) => {
    const part = runner.part(name);
    if (part) return start(part, execute, ...args);
    const given = args.map(copyOf) as A;
    return runner.load(name, execute.signal).then((part) => start(part, execute, ...given));
  });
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
  const given = args.map(copyOf) as A;
  yield* start(await runner.load(name, signal), ...given);
}

/** A copy of a list, or of an object of options and the lists in it. What a list holds is not copied. */
function copyOf(value: unknown): unknown {
  if (Array.isArray(value)) return [...value];
  if (!value || Object.getPrototypeOf(value) !== Object.prototype) return value;
  return Object.fromEntries(Object.entries(value).map(([key, held]) => [key, copyOf(held)]));
}
