// The requests a Try it made to IGDB, as a developer without igdb-kit would
// write them: one path and one Apicalypse body each, with IGDB's answer.
// igdb-kit's own log (hooks.onRequest) says how long each call took, not
// what it sent; these come from the client's fetch, so they are the bodies
// that really left. A multiquery igdb-kit grouped is split back into its
// queries, since by hand each would be its own request, and an answer
// served from the cache is replayed from the call that first fetched it.

import { cacheKey } from "../../packages/igdb-kit/src/cache.ts";
import type { CacheStore } from "../../packages/igdb-kit/src/index.ts";

export type Exchange = {
  path: string;
  body: string;
  status: number;
  ms: number;
  /** IGDB's answer, its first rows only when it is long. */
  data: unknown;
  /** Rows in the answer, before it was cut. */
  rows: number;
  /** IGDB's x-count header: the matches of the whole query. */
  total: number | null;
  /** Served from igdb-kit's cache: no request reached IGDB this time. */
  cached: boolean;
  /** Sent inside a multiquery igdb-kit grouped. */
  grouped: boolean;
};

const KEEP_ROWS = 50;
const cut = (data: unknown) =>
  Array.isArray(data) && data.length > KEEP_ROWS ? data.slice(0, KEEP_ROWS) : data;
const rowsOf = (data: unknown) => (Array.isArray(data) ? data.length : data == null ? 0 : 1);

/** The blocks of a multiquery body: `query <path> "<name>" { <body> };` on each line. */
export function splitMultiquery(body: string) {
  const out: { path: string; name: string; body: string }[] = [];
  for (const m of body.matchAll(/query (\S+) "([^"]+)" \{ ([\s\S]*?) \};/g))
    out.push({ path: m[1] as string, name: m[2] as string, body: (m[3] as string).trim() });
  return out;
}

/**
 * What a key remembers of its exchanges, so that an answer from the cache
 * can show the request it stands for. Bounded like the cache it mirrors.
 */
export class ExchangeMemo {
  private byKey = new Map<string, Exchange>();
  get(key: string) {
    return this.byKey.get(key);
  }
  async put(e: Exchange) {
    const key = await cacheKey(e.path, e.body);
    this.byKey.delete(key);
    this.byKey.set(key, e);
    if (this.byKey.size > 500) this.byKey.delete(this.byKey.keys().next().value as string);
  }
}

/** A fetch that writes each IGDB exchange of one run, and remembers it for the key. */
export function capturingFetch(memo: ExchangeMemo, out: Exchange[]): typeof fetch {
  return async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const t0 = Date.now();
    const res = await fetch(input, init);
    const m = /api\.igdb\.com\/v4\/(.+)$/.exec(url);
    if (!m) return res;
    const path = m[1] as string;
    const body = typeof init?.body === "string" ? init.body : "";
    const ms = Date.now() - t0;
    let data: unknown = null;
    try {
      data = await res.clone().json();
    } catch {}
    const count = res.headers.get("x-count");
    if (path === "multiquery" && Array.isArray(data)) {
      const blocks = splitMultiquery(body);
      for (const b of blocks) {
        const part = (data as { name: string; result?: unknown; count?: number }[]).find(
          (d) => d.name === b.name,
        );
        const value = part?.count !== undefined ? { count: part.count } : (part?.result ?? null);
        const e: Exchange = {
          path: b.path,
          body: b.body,
          status: res.status,
          ms,
          data: cut(value),
          rows: rowsOf(value),
          total: null,
          cached: false,
          grouped: blocks.length > 1,
        };
        out.push(e);
        if (res.ok) await memo.put(e);
      }
      return res;
    }
    const e: Exchange = {
      path,
      body,
      status: res.status,
      ms,
      data: cut(data),
      rows: rowsOf(data),
      total: count === null ? null : Number(count),
      cached: false,
      grouped: false,
    };
    out.push(e);
    if (res.ok) await memo.put(e);
    return res;
  };
}

/** The key's cache, which writes a hit into the run's exchanges as the request it saved. */
export function replayingCache(store: CacheStore, memo: ExchangeMemo, out: Exchange[]): CacheStore {
  return {
    get: async (key) => {
      const hit = await store.get(key);
      const e = hit ? memo.get(key) : undefined;
      if (e) out.push({ ...e, ms: 0, cached: true, grouped: false });
      return hit;
    },
    set: (key, value, ttl) => store.set(key, value, ttl),
  };
}

export { SAME_ROWS } from "./same-rows";
