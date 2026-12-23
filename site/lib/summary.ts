// The words of an answer's foot, the same on the reference pages and in the
// guides, for igdb-kit's answer and for IGDB's.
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
  const n = plural(asked, "request");
  if (cached) return asked ? `${n}, ${plural(cached, "answer")} from cache` : `${n}, from cache`;
  return queries > asked ? `${plural(queries, "query", "queries")} in ${n}` : n;
}
