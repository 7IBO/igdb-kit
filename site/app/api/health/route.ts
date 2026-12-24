// What a probe reads to know that Try it works: 503 once Twitch refuses the docs key, or without one.
// It says nothing else of the server, and counts as no visitor's run.
import { docsKeyTaken } from "@/lib/kit-client";

export const dynamic = "force-dynamic";

export async function GET() {
  const ok = await docsKeyTaken();
  return Response.json({ ok }, { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
