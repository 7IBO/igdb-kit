import type { MetadataRoute } from "next";
import { guides } from "@/lib/guides";
import { allEndpoints } from "@/lib/schema";
import { SITE } from "@/lib/site";
import { TOPICS } from "@/lib/topics";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const g = await guides();
  return [
    "",
    "/guides",
    "/functions",
    "/reference",
    "/reference/enums",
    "/changelog",
    "/legal",
    "/privacy",
    ...g.map((x) => x.path).filter((p) => p !== "/"),
    ...TOPICS.flatMap((g) => g.topics.map((t) => `/functions/${t.slug}`)),
    ...allEndpoints.map((e) => `/reference/${e}`),
  ].map((p) => ({ url: `${SITE}${p}` }));
}
