// Runs one example of the guides or of a function with igdb-kit's client, and
// answers its result with the requests the library made, and those it sent
// written out as a developer without igdb-kit would send them (lib/exchanges).
// `?by=hand` runs the code shown beside it instead, where the two differ in
// what they ask or in what they give.
import { HANDS } from "@/lib/by-hand.gen";
import { EXAMPLES, GUIDES } from "@/lib/examples.gen";
import type { Exchange } from "@/lib/exchanges";
import { answer, refuse } from "@/lib/kit-client";
import { plain } from "@/lib/plain";
import { asShown, CACHED } from "@/lib/ways";

export async function POST(request: Request, { params }: { params: Promise<{ demo: string }> }) {
  const { demo } = await params;
  const inOrder = (sent: Exchange[]) => asShown(demo, sent);
  /** The run of a name found among the docs' own, the only ones that a report of an error may hold. */
  const ours = (example: string) => ({ route: "/api/run/[demo]", path: `/api/run/${example}`, ours: true });
  const hand = Object.hasOwn(HANDS, demo) ? HANDS[demo] : undefined;
  if (hand && new URL(request.url).searchParams.get("by") === "hand") {
    const example = `${demo}?by=hand`;
    // The key's own client sends its requests, in its queue: the token the code reads is not there.
    return answer(
      request,
      async (igdb) =>
        plain(
          await hand(async (url, { body }) => {
            const path = url.split("/v4/")[1] as string;
            const { data, total } = await igdb.raw(path, body, { withCount: true });
            return Response.json(data, total === null ? {} : { headers: { "x-count": `${total}` } });
          }),
        ),
      { ...ours(example), example, inOrder },
    );
  }
  const name = demo.slice(3);
  const run = demo.startsWith("fn-")
    ? Object.hasOwn(EXAMPLES, name) && EXAMPLES[name]?.run
    : Object.hasOwn(GUIDES, demo) && GUIDES[demo];
  if (!run) return refuse(404, "Unknown example", "Only the examples of these docs run here.");
  // The one about the cache shows what the runs before it kept.
  return answer(
    request,
    async (igdb) => plain(await run(igdb)),
    CACHED.includes(demo) ? ours(demo) : { ...ours(demo), example: demo, inOrder },
  );
}
