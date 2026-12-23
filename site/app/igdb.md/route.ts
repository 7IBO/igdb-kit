// IGDB's API in one file, as the package ships it.
import { igdbText } from "@/lib/markdown";
import { textHeaders } from "@/lib/site";

export const dynamic = "force-static";
export const GET = async () => new Response(await igdbText(), { headers: textHeaders("text/markdown") });
