import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

// The pages are read, the runs are not: a crawler that called the API would
// spend the docs key. What may be listed is said by each page's robots tag.
const RUNS = "/api/";
/** They read for the training of an AI: welcome, slowly. */
const TRAINING = [
  "ClaudeBot",
  "GPTBot",
  "CCBot",
  "Amazonbot",
  "meta-externalagent",
  "FacebookBot",
  "cohere-ai",
];
/** They send no reader here, and each page they take is paid for. */
const REFUSED = [
  "AhrefsBot",
  "AhrefsSiteAudit",
  "SemrushBot",
  "SiteAuditBot",
  "MJ12bot",
  "DotBot",
  "BLEXBot",
  "DataForSeoBot",
  "serpstatbot",
  "Barkrowler",
  "SeekportBot",
  "Screaming Frog SEO Spider",
  "Bytespider",
  "PetalBot",
  "Baiduspider",
  "Sogou web spider",
  "YisouSpider",
  "360Spider",
  "ChatGLM-Spider",
  "Diffbot",
  "omgili",
  "Timpibot",
  "ImagesiftBot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      // With no « Allow: / » beside it: some robots stop at the first line that fits.
      { userAgent: "*", disallow: RUNS },
      // A robot named in a group reads no other: the rule on the runs is written again.
      { userAgent: TRAINING, disallow: RUNS, crawlDelay: 10 },
      { userAgent: REFUSED, disallow: "/" },
    ],
    sitemap: `${SITE}/sitemap.xml`,
  };
}
