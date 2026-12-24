import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

// The pages are read, the runs are not: a crawler that called the API would
// spend the docs key. What may be listed is said by each page's robots tag.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: "/api/" }, sitemap: `${SITE}/sitemap.xml` };
}
