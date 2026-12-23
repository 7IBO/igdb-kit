// IGDB's API in the format other tools read (Postman, a client generator),
// written at build from the schema igdb-kit ships.
import { openapi } from "@/lib/openapi";

export const dynamic = "force-static";
export const GET = () => Response.json(openapi());
