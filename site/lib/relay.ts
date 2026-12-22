// Try it on the real site: the builder's state goes to the docs server
// (app/api/query), which runs it with igdb-kit's client, on the docs key or
// the visitor's own. "kit" answers what igdb-kit returns; "raw" what IGDB
// answers to the library's own Apicalypse, for the tabs that show it.
import type { RequestLog } from "../../packages/igdb-kit/src/index.ts";
import { readCreds } from "./creds";
import type { Result } from "./engine";
import type { QueryState } from "./query";

export type Shape = "kit" | "raw";

type Answer = {
  data: unknown;
  http: { path: string; body: string; total?: number | null };
  calls: RequestLog[];
  ms: number;
  error?: { name: string; message: string; status?: number };
};

export async function runLive(s: QueryState, shape: Shape): Promise<Result> {
  const creds = readCreds();
  const res = await fetch("/api/query", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(creds ? { "x-igdb-client-id": creds.id, "x-igdb-client-secret": creds.secret } : {}),
    },
    body: JSON.stringify({ state: s, view: shape }),
  });
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (Array.isArray(json)) throw new Error(`${json[0]?.status} ${json[0]?.title}: ${json[0]?.cause}`);
  const a = json as Answer;
  // igdb-kit's own error, as it throws it: its class and its message.
  if (a.error) throw new Error(`${a.error.name}: ${a.error.message}`);
  const who = creds ? "your key" : "the docs key";
  const d = a.data as { data?: unknown[]; total?: number } | unknown[] | number | null;
  const rows = Array.isArray(d) ? d : d && typeof d === "object" && Array.isArray(d.data) ? d.data : null;
  const total =
    typeof d === "number"
      ? d
      : (a.http.total ??
        (d && typeof d === "object" && "total" in d ? d.total : undefined) ??
        rows?.length ??
        0);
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
    bytes: JSON.stringify(a.data).length,
    body: a.http.body,
  } as Result;
}
