// The words of an answer's foot, the same on the reference pages and in the
// guides, for igdb-kit's answer and for IGDB's.
import type { KitError } from "./answer";
import type { Exchange } from "./exchanges";

export const count = (n: number) => n.toLocaleString("en-US");
export const plural = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`;
export const kb = (bytes: number) =>
  bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(bytes < 102_400 ? 1 : 0)} kB`;

/**
 * What a run cost of IGDB's quota: the requests that reached it. An answer
 * from the cache is not one, and igdb-kit groups queries into multiqueries,
 * so there can be more queries than requests.
 */
export function requests(calls: { cached: boolean }[], queries = calls.length) {
  const asked = calls.filter((c) => !c.cached).length;
  const cached = calls.length - asked;
  if (!asked && cached) return cached === 1 ? "from cache" : `all ${count(cached)} from cache`;
  const n = plural(asked, "request");
  if (cached) return `${n}, ${count(cached)} from cache`;
  return queries > asked ? `${plural(queries, "query", "queries")} in ${n}` : n;
}

/**
 * How IGDB answered one request: its rows, out of how many when it holds
 * more, then the time it took or what spared it. The total is IGDB's x-count
 * header: said beside as many rows, it would repeat them.
 */
export function answered(e: Exchange) {
  const how = e.cached ? "from cache" : e.grouped ? "in the multiquery" : `${count(e.ms)} ms`;
  if (e.status >= 400) return [`${e.status}`, how];
  if (e.path.endsWith("/count")) {
    const n = (e.data as { count?: number } | null)?.count;
    return [n === undefined ? "count" : `count ${count(n)}`, how];
  }
  const more = e.total !== null && e.total > e.rows;
  return [more ? `${count(e.rows)} of ${plural(e.total as number, "row")}` : plural(e.rows, "row"), how];
}

/**
 * The request whose answer IGDB's view opens on: the last. When the run ended in an error of IGDB's, the last
 * one that got its `status`, since igdb-kit may then have asked for one row, to see whether the key works. When
 * igdb-kit had refused the query itself, `before` it was sent, the last one that failed, for the same reason.
 */
export function opensOn(sent: readonly Exchange[], error?: Pick<KitError, "status" | "before">): number {
  const failed = sent.map(({ status }) => (error?.before ? status >= 400 : status === error?.status));
  const at = failed.lastIndexOf(true);
  return at < 0 ? sent.length - 1 : at;
}
