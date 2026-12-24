import { llmsFullText } from "@/lib/markdown";
import { textHeaders } from "@/lib/site";

export const dynamic = "force-static";
// A search result opens a guide on its own page, never all of them in one text.
export const GET = async () =>
  new Response(await llmsFullText(), { headers: textHeaders("text/plain", false) });
