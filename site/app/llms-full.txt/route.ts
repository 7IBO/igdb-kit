import { llmsFullText } from "@/lib/markdown";
import { textHeaders } from "@/lib/site";

export const dynamic = "force-static";
export const GET = async () => new Response(await llmsFullText(), { headers: textHeaders("text/plain") });
