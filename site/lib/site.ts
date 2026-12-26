import type { Metadata } from "next";

/** The address of the docs. */
export const SITE = "https://igdb-kit.7ibo.dev";
/**
 * Whether search engines may list the docs: one switch for the robots tag of
 * every page. It goes back to false if the docs close (CONTRIBUTING.md,
 * Deploying it).
 */
export const OPEN: boolean = true;
export const NAME = "igdb-kit";
/**
 * The headers of a file written for tools: an online OpenAPI viewer reads it
 * from its own page. It has no robots tag, so a header says when no search
 * engine may list it.
 */
export const textHeaders = (type: string, listed = OPEN) => ({
  "Content-Type": `${type}; charset=utf-8`,
  "Access-Control-Allow-Origin": "*",
  ...(listed ? {} : { "X-Robots-Tag": "noindex" }),
});

/** Whether an address of the docs is a file, which the router has no page for: /igdb.md is one, /v0.13 is not. */
export const isFile = (href: string) => /\.[a-z]+$/.test(href.split(/[?#]/)[0] ?? "");

/** The address of a page's Markdown: /guides/queries.md for /guides/queries, /index.md for the home page. */
export const mdPath = (path: string) => (path === "/" ? "/index.md" : `${path}.md`);

/** What one page says of itself: its own title and description, its address, its share card. */
export function pageMeta(path: string, title: string, description: string): Metadata {
  const full = path === "/" ? title : `${title} · ${NAME}`;
  return {
    title: { absolute: full },
    description,
    alternates: { canonical: path, types: { "text/markdown": mdPath(path) } },
    openGraph: { type: "website", siteName: NAME, title, description, url: path },
    twitter: { card: "summary_large_image", title, description },
  };
}

/** The trail over a page's title, as search engines read it. */
export const trail = (steps: [name: string, path: string][]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: steps.map(([name, path], i) => ({
    "@type": "ListItem",
    position: i + 1,
    name,
    item: `${SITE}${path}`,
  })),
});

/** What the package is, for search engines: read on the home page alone. */
export const product = (version: string, description: string) => ({
  "@context": "https://schema.org",
  "@type": "SoftwareSourceCode",
  name: NAME,
  description,
  url: SITE,
  codeRepository: "https://github.com/7IBO/igdb-kit",
  programmingLanguage: "TypeScript",
  runtimePlatform: ["Node.js", "Bun"],
  license: "https://opensource.org/license/mit",
  version,
});
