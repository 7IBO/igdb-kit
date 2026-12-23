// Try it on a reference page: the builder's query run once by igdb-kit's
// client. The answer carries both views: what the library returns, and the
// requests it really sent to IGDB with IGDB's answers (lib/exchanges), so
// switching view never asks IGDB again. A query igdb-kit refuses before
// sending anything is then sent as written, so the raw view shows what IGDB
// itself says of it.

import { apicalypse } from "@/lib/code";
import { answer, refuse } from "@/lib/kit-client";
import { kitQuery } from "@/lib/kit-run";
import { checkState } from "@/lib/query";
import { allEndpoints, fieldOf } from "@/lib/schema";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { state?: unknown } | null;
  const state = checkState(body?.state);
  if (!state) return refuse(400, "Unreadable query", "The query is not one the builder writes.");
  if (!allEndpoints.includes(state.endpoint))
    return refuse(400, "Unknown endpoint", "The query names no endpoint of igdb-kit.");
  const field = (n: string) => fieldOf(state.endpoint, n);
  return answer(
    request,
    (igdb) => kitQuery(igdb, state, field),
    // As a developer would write it by hand. IGDB's own refusal is among
    // what was sent, written by the client's fetch.
    async (igdb) => {
      const path = state.returns === "count" ? `${state.endpoint}/count` : state.endpoint;
      await igdb.raw(path, apicalypse(state, field).replace(/\n/g, " ")).catch(() => {});
    },
  );
}
