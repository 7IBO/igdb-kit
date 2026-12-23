import type { MetadataRoute } from "next";
import { guides } from "@/lib/md";
import { allEndpoints } from "@/lib/schema";

// The future address of the docs; the pages stay out of search engines
// (robots in layout.tsx) until the site goes public.
const SITE = "https://igdb-kit.7ibo.dev";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const g = await guides();
  return [
    "",
    "/guides",
    "/reference",
    "/changelog",
    ...g.map((x) => `/guides/${x.slug}`),
    ...allEndpoints.map((e) => `/reference/${e}`),
  ].map((p) => ({ url: `${SITE}${p}` }));
}
