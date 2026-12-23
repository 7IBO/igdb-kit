// Try it on a reference page: the builder's query run once by igdb-kit's
// client. The answer carries both views: what the library returns, and the
// requests it really sent to IGDB with IGDB's answers (lib/exchanges), so
// switching view never asks IGDB again. A query igdb-kit refuses before
// sending anything is then sent as written, so the raw view shows what IGDB
// itself says of it.
import type { RequestLog } from "../../../../packages/igdb-kit/src/index.ts";
import { type Exchange, trim } from "../../../lib/exchanges";
import { inTime, kitError, refuse, runClient } from "../../../lib/kit-client";
import { kitQuery } from "../../../lib/kit-run";
import { apicalypse, checkState, type QueryState } from "../../../lib/query";
import { allEndpoints, fields } from "../../../lib/schema";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { state?: unknown } | null;
  const state = checkState(body?.state);
  if (!state) return refuse(400, "Unreadable query", "The query is not one the builder writes.");
  if (!allEndpoints.includes(state.endpoint))
    return refuse(400, "Unknown endpoint", "The query names no endpoint of igdb-kit.");
  const list = fields(state.endpoint);
  const field = (n: string) => list.find((f) => f.name === n);
  const log: RequestLog[] = [];
  const sent: Exchange[] = [];
  const igdb = runClient(request, log, sent);
  if (igdb instanceof Response) return igdb;
  const t0 = performance.now();
  return inTime(async () => {
    try {
      const data = await kitQuery(igdb, state, field);
      return Response.json({
        data: data ?? null,
        sent: trim(sent, data),
        calls: log,
        ms: Math.round(performance.now() - t0),
      });
    } catch (e) {
      const before = sent.length === 0;
      if (before) await sendAsWritten(igdb, state, field);
      return kitError(e, log, trim(sent, null), before);
    }
  });

  /** The query as a developer would write it by hand, sent to IGDB as it is. */
  async function sendAsWritten(
    client: Exclude<ReturnType<typeof runClient>, Response>,
    s: QueryState,
    f: typeof field,
  ) {
    const path = s.returns === "count" ? `${s.endpoint}/count` : s.endpoint;
    const body = apicalypse(s, f).replace(/\n/g, " ");
    try {
      await client.raw(path, body);
    } catch {
      // IGDB's refusal is in `sent`, written by the client's fetch.
    }
  }
}
