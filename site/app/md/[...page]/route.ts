// Every page as Markdown, at its own address with .md after it (next.config.ts leads here).
import { markdownPages } from "@/lib/markdown";
import { mdPath, OPEN, SITE, textHeaders } from "@/lib/site";

export const dynamic = "force-static";
export const dynamicParams = false;

type Props = { params: Promise<{ page: string[] }> };
const partsOf = (path: string) => mdPath(path).slice(1, -".md".length).split("/");

export async function generateStaticParams() {
  return (await markdownPages()).map((p) => ({ page: partsOf(p.path) }));
}

export async function GET(_: Request, { params }: Props) {
  const at = (await params).page.join("/");
  const page = (await markdownPages()).find((p) => partsOf(p.path).join("/") === at);
  if (!page) return new Response("No such page", { status: 404 });
  return new Response(await page.text(), {
    // Search engines list the page, not its copy.
    headers: {
      ...textHeaders("text/markdown", OPEN && !page.older),
      Link: `<${SITE}${page.path}>; rel="canonical"`,
    },
  });
}
