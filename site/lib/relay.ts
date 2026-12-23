// Try it on the real site: the builder's state goes to the docs server
// (app/api/query), which runs it once with igdb-kit's client, on the docs
// key or the visitor's own. One answer holds both views: what igdb-kit
// returns, and the requests it sent to IGDB with IGDB's answers.
import type { RequestLog } from "../../packages/igdb-kit/src/index.ts";
import { markRefused, readCreds } from "./creds";
import { SAME_ROWS } from "./same-rows";

/** The failure of a run on a key Twitch refuses: the answer offers "Change key". */
export const KEY_REFUSED =
  "Twitch refused your key: its Client ID or client secret is wrong, or the app was deleted.";

import type { KitError, Result } from "./engine";
import type { Exchange } from "./exchanges";
import type { QueryState } from "./query";

export type Shape = "kit" | "raw";

type Answer = {
  data: unknown;
  sent: Exchange[];
  calls: RequestLog[];
  ms: number;
  error?: KitError;
};

export async function runLive(s: QueryState): Promise<Result> {
  const creds = readCreds();
  const res = await fetch("/api/query", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(creds ? { "x-igdb-client-id": creds.id, "x-igdb-client-secret": creds.secret } : {}),
    },
    body: JSON.stringify({ state: s }),
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (Array.isArray(json)) throw new Error(`${json[0]?.status} ${json[0]?.title}: ${json[0]?.cause}`);
  const a = json as Answer;
  const own = Array.isArray(a.data) ? a.data : ((a.data as { data?: unknown[] } | null)?.data ?? null);
  for (const e of a.sent ?? []) if (e.data === SAME_ROWS) e.data = own;
  // IGDB's or the network's error fails the run; one igdb-kit raised about
  // the query is an answer of its own, beside what IGDB says of it.
  if (a.error?.name === "AuthError" && creds) {
    markRefused();
    throw new Error(KEY_REFUSED);
  }
  if (a.error && !a.error.query) throw new Error(`${a.error.name}: ${a.error.message}`);
  const who = creds ? "your key" : "the docs key";
  const d = a.data as { data?: unknown[]; total?: number } | unknown[] | number | null;
  const rows = Array.isArray(d) ? d : d && typeof d === "object" && Array.isArray(d.data) ? d.data : null;
  const total =
    typeof d === "number"
      ? d
      : ((d && typeof d === "object" && "total" in d ? d.total : undefined) ?? a.sent.at(-1)?.total ?? null);
  const trace = a.calls.map((c) => ({
    name: `${c.method} /${c.path}${c.blocks > 1 ? ` (${c.blocks} queries)` : ""}`,
    detail: c.cached
      ? "Served from igdb-kit's cache, without a call to IGDB. It keeps answers 5 minutes."
      : `Asked IGDB with ${who}${c.attempt > 1 ? `, try ${c.attempt}` : ""}. The answer is kept 5 minutes.`,
    ms: c.durationMs,
    ok: c.status > 0 && c.status < 400,
  }));
  return {
    data: a.data,
    trace,
    count: rows ? rows.length : d == null ? 0 : 1,
    total,
    missing: [],
    bytes: JSON.stringify(a.data ?? null).length,
    sent: a.sent,
    kitError: a.error,
  } as Result;
}
