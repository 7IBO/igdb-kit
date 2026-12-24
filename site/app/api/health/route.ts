// What a probe reads to know that Twitch still takes the docs key: 503 once it does not, or without one.
// It says nothing else of the server, not even that IGDB is down, and counts as no visitor's run.
import { docsKeyTaken } from "@/lib/kit-client";

export const dynamic = "force-dynamic";

export async function GET() {
  const ok = await docsKeyTaken();
  return Response.json({ ok }, { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
