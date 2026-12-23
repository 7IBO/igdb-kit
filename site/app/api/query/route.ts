// Try it on a reference page: the builder's query run once by igdb-kit's
// client. The answer carries both views: what the library returns, and the
// requests it really sent to IGDB with IGDB's answers (lib/exchanges), so
// switching view never asks IGDB again. A query igdb-kit refuses before
// sending anything is then sent as written, so the raw view shows what IGDB
// itself says of it.
import type { RequestLog } from "../../../../packages/igdb-kit/src/index.ts";
import { type Exchange, SAME_ROWS } from "../../../lib/exchanges";
import { kitError, refuse, runClient } from "../../../lib/kit-client";
import { kitQuery } from "../../../lib/kit-run";
import { apicalypse, type QueryState } from "../../../lib/query";
import { allEndpoints, fields } from "../../../lib/schema";

export async function POST(request: Request) {
  const { state } = (await request.json()) as { state: QueryState };
  if (!state || !allEndpoints.includes(state.endpoint))
    return refuse(400, "Unknown endpoint", "The query names no endpoint of igdb-kit.");
  const list = fields(state.endpoint);
  const field = (n: string) => list.find((f) => f.name === n);
  const log: RequestLog[] = [];
  const sent: Exchange[] = [];
  const igdb = runClient(request, log, sent);
  if (igdb instanceof Response) return igdb;
  const t0 = performance.now();
  try {
    const data = await kitQuery(igdb, state, field);
    // IGDB's rows are often igdb-kit's rows as they are: sent once, with
    // the exchange pointing at them, rather than twice (1.7 MB for a
    // franchise's every game, 23/12).
    const rows = JSON.stringify(Array.isArray(data) ? data : ((data as { data?: unknown })?.data ?? null));
    for (const e of sent) if (JSON.stringify(e.data) === rows) e.data = SAME_ROWS;
    return Response.json({ data: data ?? null, sent, calls: log, ms: Math.round(performance.now() - t0) });
  } catch (e) {
    const before = sent.length === 0;
    if (before) await sendAsWritten(igdb, state, field);
    return kitError(e, log, sent, before);
  }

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
