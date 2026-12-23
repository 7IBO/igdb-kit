// Try it on the real site: the builder's state goes to the docs server
// (app/api/query), which runs it once with igdb-kit's client, on the docs
// key or the visitor's own. One answer holds both views: what igdb-kit
// returns, and the requests it sent to IGDB with IGDB's answers.
import type { RequestLog } from "../../packages/igdb-kit/src/index.ts";
import type { KitError, Result, Trace } from "./answer";
import { markRefused, readCreds } from "./creds";
import type { Exchange } from "./exchanges";
import type { QueryState } from "./query";
import { fill } from "./same-rows";
import { kb } from "./summary";

/** The failure of a run on a key Twitch refuses: the answer offers "Change key". */
export const KEY_REFUSED =
  "Twitch refused your key: its Client ID or client secret is wrong, or the app was deleted.";

/** Longer than the docs server gives a run (RUN_MS in lib/kit-client), so its own words arrive first. */
const WAIT_MS = 13_000;
export const UNREACHED = "The docs could not be reached. Check your connection and try again.";

type Answer = {
  data: unknown;
  sent: Exchange[];
  calls: RequestLog[];
  ms: number;
  error?: KitError;
};

/** The calls of a run as the bubble of its answer says them. */
export const traceOf = (calls: RequestLog[], ownKey: boolean): Trace[] =>
  calls.map((c) => ({
    name: `${c.method} /${c.path}${c.blocks > 1 ? ` (${c.blocks} queries)` : ""}`,
    detail: c.cached
      ? "Served from igdb-kit's cache, without a call to IGDB. It keeps answers 5 minutes."
      : `Asked IGDB with ${ownKey ? "your key" : "the docs key"}${c.attempt > 1 ? `, try ${c.attempt}` : ""}. The answer is kept 5 minutes.`,
    ms: c.durationMs,
    size: kb(c.bytes),
    cached: c.cached,
  }));

export async function runLive(s: QueryState): Promise<Result> {
  const creds = readCreds();
  const res = await fetch("/api/query", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(creds ? { "x-igdb-client-id": creds.id, "x-igdb-client-secret": creds.secret } : {}),
    },
    body: JSON.stringify({ state: s }),
    signal: AbortSignal.timeout(WAIT_MS),
  }).catch(() => {
    throw new Error(UNREACHED);
  });
  const json = await res.json().catch(() => null);
  if (!json) throw new Error(UNREACHED);
  // The docs server refused the run (no key, too many runs, too long).
  if (Array.isArray(json)) throw new Error(json[0]?.cause);
  const a = json as Answer;
  const sent = fill(a.sent, a.data);
  // IGDB's or the network's error fails the run; one igdb-kit raised about
  // the query is an answer of its own, beside what IGDB says of it.
  if (a.error?.name === "AuthError" && creds) {
    markRefused();
    throw new Error(KEY_REFUSED);
  }
  if (a.error && !a.error.query) throw new Error(`${a.error.name}: ${a.error.message}`);
  const d = a.data as { data?: unknown[]; total?: number } | unknown[] | number | null;
  const rows = Array.isArray(d) ? d : d && typeof d === "object" && Array.isArray(d.data) ? d.data : null;
  const total =
    typeof d === "number"
      ? d
      : ((d && typeof d === "object" && "total" in d ? d.total : undefined) ?? sent.at(-1)?.total ?? null);
  return {
    data: a.data,
    trace: traceOf(a.calls, creds !== null),
    count: rows ? rows.length : d == null ? 0 : 1,
    total,
    sent,
    kitError: a.error,
  };
}
