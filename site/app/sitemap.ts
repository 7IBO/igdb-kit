import type { MetadataRoute } from "next";
import { guides } from "@/lib/md";
import { allEndpoints } from "@/lib/schema";
import { SITE } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const g = await guides();
  return [
    "",
    "/guides",
    "/reference",
    "/reference/enums",
    "/changelog",
    ...g.map((x) => `/guides/${x.slug}`),
    ...allEndpoints.map((e) => `/reference/${e}`),
  ].map((p) => ({ url: `${SITE}${p}` }));
}
