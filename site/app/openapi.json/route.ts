// IGDB's API in the format other tools read (Postman, a client generator),
// written at build from the schema igdb-kit ships.
import { openapi } from "@/lib/openapi";
import { textHeaders } from "@/lib/site";

export const dynamic = "force-static";
export const GET = async () => Response.json(await openapi(), { headers: textHeaders("application/json") });
