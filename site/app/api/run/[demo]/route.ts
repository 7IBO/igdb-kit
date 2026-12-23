// Runs one example of the guides with igdb-kit's client, and answers its
// result with the requests the library made, and those it sent written out
// as a developer without igdb-kit would send them (lib/exchanges).
import type { RequestLog } from "../../../../../packages/igdb-kit/src/index.ts";
import { DEMOS } from "../../../../lib/demos";
import type { Exchange } from "../../../../lib/exchanges";
import { kitError, refuse, runClient } from "../../../../lib/kit-client";

export async function POST(request: Request, { params }: { params: Promise<{ demo: string }> }) {
  const { demo } = await params;
  const d = Object.hasOwn(DEMOS, demo) ? DEMOS[demo] : undefined;
  if (!d) return refuse(404, "Unknown example", "Only the examples of the guides run here.");
  const log: RequestLog[] = [];
  const sent: Exchange[] = [];
  const igdb = runClient(request, log, sent);
  if (igdb instanceof Response) return igdb;
  const t0 = performance.now();
  try {
    const data = await d.run(igdb);
    return Response.json({ data, sent, calls: log, ms: Math.round(performance.now() - t0) });
  } catch (e) {
    return kitError(e, log, sent);
  }
}
