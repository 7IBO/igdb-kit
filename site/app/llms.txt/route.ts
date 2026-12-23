// The package's llms.txt, served at the site's root where assistants look
// for it, so the site and the npm package point at the same guides.
import { readFile } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-static";

export async function GET() {
  const text = await readFile(path.join(process.cwd(), "..", "packages", "igdb-kit", "llms.txt"), "utf8");
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
