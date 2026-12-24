// Runs one example of the guides or of a function with igdb-kit's client, and
// answers its result with the requests the library made, and those it sent
// written out as a developer without igdb-kit would send them (lib/exchanges).
// `?by=hand` runs the code shown beside it instead, where its requests are others.
import { HANDS } from "@/lib/by-hand.gen";
import { DEMOS } from "@/lib/demos";
import { EXAMPLES } from "@/lib/examples.gen";
import { answer, refuse } from "@/lib/kit-client";

export async function POST(request: Request, { params }: { params: Promise<{ demo: string }> }) {
  const { demo } = await params;
  const hand = Object.hasOwn(HANDS, demo) ? HANDS[demo] : undefined;
  if (hand && new URL(request.url).searchParams.get("by") === "hand")
    // The key's own client sends them, in its queue: the keys that the code writes are not read.
    return answer(request, (igdb) =>
      hand(async (url, { body }) => Response.json(await igdb.raw(url.split("/v4/")[1] as string, body))),
    );
  const of = demo.startsWith("fn-") ? EXAMPLES : DEMOS;
  const name = demo.replace(/^fn-/, "");
  const d = Object.hasOwn(of, name) ? of[name] : undefined;
  if (!d) return refuse(404, "Unknown example", "Only the examples of these docs run here.");
  return answer(request, async (igdb) => plain(await d.run(igdb)));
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
