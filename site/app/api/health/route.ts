// What a probe reads to know that Twitch still takes the docs key: 503 once it does not, or without one.
// It says the commit online too, and nothing else of the server, not even that IGDB is down. It counts
// as no visitor's run.
import { docsKeyTaken } from "@/lib/kit-client";

export const dynamic = "force-dynamic";

export async function GET() {
  const ok = await docsKeyTaken();
  const commit = process.env.VERCEL_GIT_COMMIT_SHA;
  return Response.json({ ok, commit }, { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } });
}
