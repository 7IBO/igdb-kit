import path from "node:path";
import type { NextConfig } from "next";
import { leadsOn, RETIRED } from "./lib/retired";

const root = path.resolve(import.meta.dirname, "..");

// An assistant that asks for Markdown gets it at the page's own address.
const has = [{ type: "header" as const, key: "accept", value: "(.*)text/markdown(.*)" }];
const SECTIONS = "guides|functions|reference|changelog|legal|privacy";
/** The docs of an earlier version: /v0.13. */
const OLDER = "/:version(v\\d+\\.\\d+)";

/**
 * What a page may load and do. The pages are made at build, where no nonce can
 * be theirs: Next.js's own inline scripts stay allowed, the rest is closed.
 * React needs eval in development only.
 */
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://images.igdb.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");
const HEADERS = {
  "Content-Security-Policy": CSP,
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

const config: NextConfig = {
  images: { unoptimized: true },
  // The repository's CLAUDE.md says where Next.js's own docs are: no AGENTS.md written beside it.
  agentRules: false,
  experimental: { agentUpgrade: false },
  reactCompiler: true,
  poweredByHeader: false,
  outputFileTracingRoot: root,
  turbopack: { root },
  headers: async () => [
    { source: "/:path*", headers: Object.entries(HEADERS).map(([key, value]) => ({ key, value })) },
    {
      // When a cover changes, IGDB gives it a new id: a file here never changes. A search engine
      // finds a cover at its publisher's, not here.
      source: "/covers/:file",
      headers: [
        { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        { key: "X-Robots-Tag", value: "noindex" },
      ],
    },
  ],
  // The file docs/getting-started.md is the home page: its address as a guide leads there.
  redirects: async () => [
    { source: "/guides/getting-started.md", destination: "/index.md", permanent: true },
    { source: "/guides/getting-started", destination: "/", permanent: true },
    ...RETIRED.flatMap(leadsOn),
  ],
  rewrites: async () => ({
    beforeFiles: [
      { source: "/", has, destination: "/md/index" },
      { source: `/:section(${SECTIONS})`, has, destination: "/md/:section" },
      { source: `/:section(${SECTIONS})/:page([\\w-]+)`, has, destination: "/md/:section/:page" },
      // An address that ends in .md is Markdown already: the rules after the files take it.
      { source: `${OLDER}/:page([\\w-]+)*`, has, destination: "/md/:version/:page*" },
    ],
    // After the files: igdb.md is one of them.
    afterFiles: [
      { source: "/.md", destination: "/md/index" },
      { source: "/:page*.md", destination: "/md/:page*" },
    ],
    fallback: [],
  }),
};

export default config;
