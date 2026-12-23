import { mainField } from "@/lib/links";
import { card } from "@/lib/og";
import { allEndpoints, fields, title } from "@/lib/schema";
import { leadOf } from "@/lib/seo";

export { contentType, size } from "@/lib/og";
export const alt = "An endpoint of the IGDB API, with its typed fields and a query to run";
export const dynamicParams = false;
export function generateStaticParams() {
  return allEndpoints.map((endpoint) => ({ endpoint }));
}
export default async function Image({ params }: { params: Promise<{ endpoint: string }> }) {
  const { endpoint } = await params;
  return card({
    title: `IGDB ${title(endpoint).toLowerCase()}`,
    text: `${leadOf(endpoint)} ${fields(endpoint).length} fields.`,
    code: `igdb.${endpoint}.select("${mainField(endpoint)}")`,
  });
}
