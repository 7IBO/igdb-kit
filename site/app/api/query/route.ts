// Try it on a reference page: the builder's query run by igdb-kit's client.
// The igdb-kit view answers what the library returns; the raw view sends the
// library's own Apicalypse (toRequest) as it is, for the tabs that show it.
import type { RequestLog } from "../../../../packages/igdb-kit/src/index.ts";
import { kitError, refuse, runClient } from "../../../lib/kit-client";
import { kitQuery } from "../../../lib/kit-run";
import type { QueryState } from "../../../lib/query";
import { allEndpoints, fields } from "../../../lib/schema";

export async function POST(request: Request) {
  const { state, view } = (await request.json()) as { state: QueryState; view: "kit" | "raw" };
  if (!state || !allEndpoints.includes(state.endpoint))
    return refuse(400, "Unknown endpoint", "The query names no endpoint of igdb-kit.");
  const list = fields(state.endpoint);
  const field = (n: string) => list.find((f) => f.name === n);
  const log: RequestLog[] = [];
  const igdb = runClient(request, log);
  if (igdb instanceof Response) return igdb;
  const t0 = performance.now();
  try {
    const q = kitQuery(igdb, state, field);
    const req = q.toRequest();
    if (view === "raw") {
      const { data, total } = await igdb.raw(req.path, req.body, { withCount: true });
      return Response.json({
        data,
        http: { path: req.path, body: req.body, total },
        calls: log,
        ms: Math.round(performance.now() - t0),
      });
    }
    const data = await q.execute();
    return Response.json({
      data: data ?? null,
      http: { path: req.path, body: req.body },
      calls: log,
      ms: Math.round(performance.now() - t0),
    });
  } catch (e) {
    return kitError(e, log);
  }
}
