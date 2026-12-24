// The requests a Try it made to IGDB, as a developer without igdb-kit would
// write them: one path and one Apicalypse body each, with IGDB's answer.
// igdb-kit's own log (hooks.onRequest) says how long each call took, not
// what it sent; these come from the client's fetch, so they are the bodies
// that really left. A multiquery igdb-kit grouped is split back into its
// queries, since by hand each would be its own request, and an answer
// served from the cache is replayed from the call that first fetched it.

import { cacheKey } from "../../packages/igdb-kit/src/cache.ts";
import type { CacheStore } from "../../packages/igdb-kit/src/index.ts";
import { SAME_ROWS } from "./same-rows";

export type Exchange = {
  path: string;
  body: string;
  status: number;
  ms: number;
  /** IGDB's answer; trim() keeps its first rows only when it is long. */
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
const rowsOf = (data: unknown) => (Array.isArray(data) ? data.length : data == null ? 0 : 1);

/** The blocks of a multiquery igdb-kit wrote, each on a line: `query <path> "<name>" { <body> };`. */
export function splitMultiquery(body: string) {
  const out: { path: string; name: string; body: string }[] = [];
  for (const m of body.matchAll(/query (\S+) "([^"]+)" \{ ([\s\S]*?) \};/g))
    out.push({ path: m[1] as string, name: m[2] as string, body: (m[3] as string).trim() });
  return out;
}

/**
 * The exchanges as the page needs them. IGDB's rows are often igdb-kit's as
 * they are: those are sent once, the exchange pointing at them, whatever
 * their number, so the raw view holds every row igdb-kit's does. Any other
 * long answer (the ids of a lookup) keeps its first rows.
 */
export function trim(sent: Exchange[], kit: unknown): Exchange[] {
  const own = JSON.stringify(Array.isArray(kit) ? kit : ((kit as { data?: unknown } | null)?.data ?? null));
  return sent.map((e) => {
    if (!Array.isArray(e.data)) return e;
    if (JSON.stringify(e.data) === own) return { ...e, data: SAME_ROWS };
    return e.data.length > KEEP_ROWS ? { ...e, data: e.data.slice(0, KEEP_ROWS) } : e;
  });
}

/**
 * What a key remembers of its exchanges, so that an answer from the cache
 * can show the request it stands for. The answer itself stays in the cache,
 * which bounds its size: kept here too, 500 large answers filled the memory.
 */
export class ExchangeMemo {
  private byKey = new Map<string, Omit<Exchange, "data">>();
  get(key: string) {
    return this.byKey.get(key);
  }
  async put({ data: _data, ...e }: Exchange) {
    const key = await cacheKey(e.path, e.body);
    this.byKey.delete(key);
    this.byKey.set(key, e);
    if (this.byKey.size > 500) this.byKey.delete(this.byKey.keys().next().value as string);
  }
}

/** A fetch that writes each IGDB exchange of one run, and remembers it for the key. */
export function capturingFetch(memo: ExchangeMemo, out: Exchange[], run?: AbortSignal) {
  return async (url: string, init?: RequestInit) => {
    const t0 = Date.now();
    const signals = [init?.signal, run].filter((s): s is AbortSignal => Boolean(s));
    // The library asks for its tokens here too. Next.js may write to its disk
    // cache the answer of a fetch that does not say so, and the privacy page
    // promises that nothing of a visitor's key gets there.
    const res = await fetch(url, {
      ...init,
      cache: "no-store",
      signal: signals.length ? AbortSignal.any(signals) : null,
    });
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
    // One written by hand goes over several lines, and stays the request it is.
    const blocks = path === "multiquery" ? splitMultiquery(body) : [];
    if (blocks.length && Array.isArray(data)) {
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
          data: value,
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
      data,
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
      if (e && hit)
        out.push({
          ...e,
          data: (JSON.parse(hit) as { data?: unknown }).data ?? null,
          ms: 0,
          cached: true,
          grouped: false,
        });
      return hit;
    },
    set: (key, value, ttl) => store.set(key, value, ttl),
  };
}
