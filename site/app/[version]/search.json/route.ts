import { olderOf, olders } from "@/lib/older";
import { olderEntries } from "@/lib/search-index";

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = async () => (await olders()).map((v) => ({ version: v.base.slice(1) }));

export async function GET(_: Request, { params }: { params: Promise<{ version: string }> }) {
  const older = await olderOf((await params).version);
  return older ? Response.json(await olderEntries(older)) : new Response(null, { status: 404 });
}
