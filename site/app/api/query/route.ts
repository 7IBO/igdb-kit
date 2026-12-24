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

/** The longest query the form writes is a tenth of this. */
const LONGEST = 64_000;
/** igdb-kit asks IGDB for the id of each: more would keep the key busy for one run. */
const MOST_NAMED = 20;

const read = (text: string): unknown => {
  try {
    return JSON.parse(text)?.state;
  } catch {
    return null;
  }
};

export async function POST(request: Request) {
  const text = await request.text().catch(() => "");
  const state = text.length > LONGEST ? null : checkState(read(text));
  if (!state) return refuse(400, "Unreadable query", "The query is not one the builder writes.");
  const named = state.where.flatMap((c) => (c.op === "named" ? c.values : []));
  if (named.length > MOST_NAMED)
    return refuse(400, "Too many names", `A query names ${MOST_NAMED} values at most here. Give their ids.`);
  if (!allEndpoints.includes(state.endpoint))
    return refuse(400, "Unknown endpoint", "The query names no endpoint of igdb-kit.");
  const field = (n: string) => fieldOf(state.endpoint, n);
  return answer(
    request,
    (igdb) => kitQuery(igdb, state, field),
    // As a developer would write it by hand. IGDB's own refusal is among
    // what was sent, written by the client's fetch.
    {
      refused: async (igdb) => {
        const path = state.returns === "count" ? `${state.endpoint}/count` : state.endpoint;
        await igdb.raw(path, apicalypse(state, field).replace(/\n/g, " ")).catch(() => {});
      },
    },
  );
}
