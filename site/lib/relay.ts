// Try it on the real site: the builder's state, or the name of a guide's
// example, goes to the docs server (app/api), which runs it once with
// igdb-kit's client, on the docs key or the visitor's own. One answer holds
// both views: what igdb-kit returns, and the requests it sent to IGDB with
// IGDB's answers.
import type { RequestLog } from "../../packages/igdb-kit/src/index.ts";
import type { KitError, Result, Trace } from "./answer";
import { markRefused, readCreds } from "./creds";
import type { Exchange } from "./exchanges";
import type { QueryState } from "./query";
import { fill } from "./same-rows";
import { kb } from "./summary";

/** A run that gave no answer, and the way out the page offers: another key, or a lighter query. */
export class Failure extends Error {
  readonly offer?: "key" | "lighter";
  constructor(message = "The request failed.", offer?: "key" | "lighter") {
    super(message);
    this.offer = offer;
  }
}

/** Longer than the docs server gives a run (RUN_MS in lib/kit-client), so its own words arrive first. */
const WAIT_MS = 13_000;
const UNREACHED = "The docs could not be reached. Check your connection and try again.";
const DOWN = (status: number) => `The docs server failed, with status ${status}. Try again in a moment.`;
const CROWDED = "Too many runs from your network. Try again in a few minutes.";
const KEY_REFUSED =
  "Twitch refused your key: its Client ID or client secret is wrong, or the application was deleted.";
const DOCS_KEY_REFUSED = "Twitch refused the docs key. Try it still answers with yours.";

export type Answer = {
  data: unknown;
  sent: Exchange[];
  calls: RequestLog[];
  ms: number;
  error?: KitError;
};

/** Sends a run to the docs server, on the visitor's key when they gave one. */
export async function ask(path: string, body?: unknown): Promise<Answer> {
  const creds = readCreds();
  const res = await fetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(creds ? { "x-igdb-client-id": creds.id, "x-igdb-client-secret": creds.secret } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(WAIT_MS),
  }).catch(() => null);
  const json = await res?.json().catch(() => null);
  if (!res || (res.ok && !json)) throw new Failure(UNREACHED);
  // The docs server refused the run: no key, too many runs, too long.
  if (Array.isArray(json)) {
    const { status, cause } = json[0] ?? {};
    const key = !creds && (status === 429 || status === 503);
    throw new Failure(cause, status === 504 ? "lighter" : key ? "key" : undefined);
  }
  // The host answers in the docs server's place when it is down, or past a limit of its own.
  if (!Array.isArray(json?.sent)) throw new Failure(res.status === 429 ? CROWDED : DOWN(res.status));
  const a = json as Answer;
  if (a.error?.name === "AuthError") {
    if (creds) markRefused();
    throw new Failure(creds ? KEY_REFUSED : DOCS_KEY_REFUSED, "key");
  }
  if (a.error?.name === "PayloadTooLargeError") throw new Failure("IGDB refused it: above 10 MB.", "lighter");
  return { ...a, sent: fill(a.sent, a.data) };
}

/** The calls of a run as the bubble of its answer says them. */
export const traceOf = (calls: RequestLog[]): Trace[] =>
  calls.map((c) => ({
    name: `${c.method} /${c.path}${c.blocks > 1 ? ` (${c.blocks} queries)` : ""}`,
    detail: c.attempt > 1 ? `try ${c.attempt}` : "",
    ms: c.durationMs,
    size: kb(c.bytes),
    cached: c.cached,
  }));

/** The page's query, run. */
export async function runLive(s: QueryState): Promise<Result> {
  const { sent, ...a } = await ask("/api/query", { state: s });
  // IGDB's or the network's error fails the run; one igdb-kit raised about
  // the query is an answer of its own, beside what IGDB says of it.
  if (a.error && !a.error.query) throw new Failure(`${a.error.name}: ${a.error.message}`);
  const d = a.data as { data?: unknown[]; total?: number } | unknown[] | number | null;
  const rows = Array.isArray(d) ? d : d && typeof d === "object" && Array.isArray(d.data) ? d.data : null;
  const total =
    typeof d === "number"
      ? d
      : ((d && typeof d === "object" && "total" in d ? d.total : undefined) ?? sent.at(-1)?.total ?? null);
  return {
    data: a.data,
    trace: traceOf(a.calls),
    count: rows ? rows.length : d == null ? 0 : 1,
    total,
    sent,
    kitError: a.error,
  };
}
