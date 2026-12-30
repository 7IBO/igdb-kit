// Checks a visitor's own key before Try it uses it: one count of platforms,
// the smallest request IGDB answers, so a wrong ID or secret is said at once.
import { report } from "@/lib/console-errors";
import { KEY_REFUSED, runClient } from "@/lib/kit-client";
import { AuthError } from "../../../../packages/igdb-kit/src/index.ts";

/** What the form of the key reads. */
const no = (status: number, message: string) => Response.json({ ok: false, message }, { status });

export async function POST(request: Request) {
  if (!request.headers.get("x-igdb-client-id") || !request.headers.get("x-igdb-client-secret"))
    return no(400, "Enter a Client ID and a client secret.");
  const client = runClient(request);
  if (client instanceof Response) return no(client.status, (await client.json())[0].cause);
  try {
    await client.raw("platforms/count", "");
    return Response.json({ ok: true });
  } catch (e) {
    await report(e, { route: "/api/key", method: "POST" }, { ours: true, ownKey: true });
    return e instanceof AuthError
      ? no(401, KEY_REFUSED)
      : no(502, "IGDB did not answer. Try again in a moment.");
  }
}
