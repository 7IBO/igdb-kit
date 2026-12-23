import { guides } from "@/lib/guides";
import { card } from "@/lib/og";
import { GUIDE } from "@/lib/seo";

export { contentType, size } from "@/lib/og";
export const alt = "A guide of igdb-kit, the typed IGDB API client";
export const dynamicParams = false;
export async function generateStaticParams() {
  return (await guides()).filter((g) => g.path !== "/").map((g) => ({ slug: g.slug }));
}
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { title, description } = GUIDE[(await params).slug] as (typeof GUIDE)[string];
  return card({ title, text: description, code: "npm i igdb-kit" });
}
