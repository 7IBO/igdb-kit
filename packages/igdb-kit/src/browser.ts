import { type IGDBClient, type IGDBProxyClientOptions, makeClient, proxyTransport } from "./client";
import { IGDBError } from "./core/errors";
import { PartFile } from "./query/part-file";
import type { Parts } from "./query/parts";

export type * from "./exports";

const files: { [K in keyof Parts]: PartFile<Parts[K]> } = {
  byGame: new PartFile(() => import("./links/by-game")),
  expand: new PartFile(() => import("./links/expand")),
  external: new PartFile(() => import("./query/external")),
  lookups: new PartFile(() => import("./query/lookups")),
  match: new PartFile(() => import("./query/match")),
  popularity: new PartFile(() => import("./query/popularity")),
  related: new PartFile(() => import("./query/related")),
  releases: new PartFile(() => import("./query/releases")),
  removed: new PartFile(() => import("./query/removed")),
  searchAll: new PartFile(() => import("./query/search-all")),
  sync: new PartFile(() => import("./query/sync")),
  webhooks: new PartFile(() => import("./webhooks/api")),
};

/**
 * Creates the client of a page: the one of `igdb-kit` with `proxyUrl`, which starts with less code.
 * The code of most methods that send several requests (`match()`, `searchAll()`, `popular()`…), of the
 * names in a filter (`developedBy("FromSoftware")`) and of `webhooks` comes at the first call. When it
 * cannot be downloaded, that call throws a `NetworkError`.
 *
 * ```ts
 * import { createIGDB } from "igdb-kit/browser";
 *
 * const igdb = createIGDB({ proxyUrl: "/api/igdb" });
 * await igdb.games.select("name").findById(1942);
 * // { id: 1942, name: "The Witcher 3: Wild Hunt" }
 * ```
 */
export function createIGDB(options: IGDBProxyClientOptions): IGDBClient {
  // A file that is not type-checked can pass a key, or nothing.
  if (options?.proxyUrl == null)
    throw new IGDBError(
      "createIGDB() of igdb-kit/browser takes the address of your proxy: createIGDB({ proxyUrl }) (see igdb-kit/proxy). " +
        "With a key, on a server, import it from igdb-kit",
    );
  return makeClient(options, proxyTransport(options), {
    part: (name) => files[name].here,
    load: (name, wait) => files[name].load(wait),
  });
}
