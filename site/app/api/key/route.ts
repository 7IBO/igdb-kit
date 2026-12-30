// Checks a visitor's own key before Try it uses it: one count of platforms,
// the smallest request IGDB answers, so a wrong ID or secret is said at once.
import { isAnswer, report } from "@/lib/console-errors";
import { runClient } from "@/lib/kit-client";

export async function POST(request: Request) {
  if (!request.headers.get("x-igdb-client-id") || !request.headers.get("x-igdb-client-secret"))
    return Response.json({ ok: false, message: "Enter a Client ID and a client secret." }, { status: 400 });
  const client = runClient(request);
  if (client instanceof Response) return client;
  try {
    await client.raw("platforms/count", "");
    return Response.json({ ok: true });
  } catch (e) {
    if (!isAnswer(e)) await report(e, { route: "/api/key", method: "POST" });
    const name = (e as { name?: string }).name;
    return Response.json(
      {
        ok: false,
        message:
          name === "AuthError"
            ? "Twitch refused this key: check the Client ID and the client secret."
            : "IGDB did not answer. Try again in a moment.",
      },
      { status: name === "AuthError" ? 401 : 502 },
    );
  }
}
