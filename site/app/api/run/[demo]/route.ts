// Runs one example of the guides or of a function with igdb-kit's client, and answers its
// result with the requests the library made, and those it sent written out
// as a developer without igdb-kit would send them (lib/exchanges).
import type { RequestLog } from "../../../../../packages/igdb-kit/src/index.ts";
import { DEMOS } from "../../../../lib/demos";
import { EXAMPLES } from "../../../../lib/examples.gen";
import { type Exchange, trim } from "../../../../lib/exchanges";
import { inTime, kitError, refuse, runClient } from "../../../../lib/kit-client";

export async function POST(request: Request, { params }: { params: Promise<{ demo: string }> }) {
  const { demo } = await params;
  const of = demo.startsWith("fn-") ? EXAMPLES : DEMOS;
  const name = demo.replace(/^fn-/, "");
  const d = Object.hasOwn(of, name) ? of[name] : undefined;
  if (!d) return refuse(404, "Unknown example", "Only the examples of these docs run here.");
  const log: RequestLog[] = [];
  const sent: Exchange[] = [];
  const igdb = runClient(request, log, sent);
  if (igdb instanceof Response) return igdb;
  const t0 = performance.now();
  return inTime(async () => {
    try {
      const data = plain(await d.run(igdb));
      return Response.json({
        data,
        sent: trim(sent, data),
        calls: log,
        ms: Math.round(performance.now() - t0),
      });
    } catch (e) {
      return kitError(e, log, trim(sent, null));
    }
  });
}

/** A Map as an object, at its own level or under a key: JSON writes it empty. */
const plain = (v: unknown): unknown =>
  v instanceof Map
    ? Object.fromEntries(v)
    : v && Object.getPrototypeOf(v) === Object.prototype
      ? Object.fromEntries(
          Object.entries(v).map(([k, x]) => [k, x instanceof Map ? Object.fromEntries(x) : x]),
        )
      : v;
