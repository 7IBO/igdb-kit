import path from "node:path";
import type { NextConfig } from "next";

const root = path.resolve(import.meta.dirname, "..");

// An assistant that asks for Markdown gets it at the page's own address.
const has = [{ type: "header" as const, key: "accept", value: "(.*)text/markdown(.*)" }];
const SECTIONS = "guides|functions|reference|changelog";

const config: NextConfig = {
  images: { unoptimized: true },
  // The repository's CLAUDE.md says where Next.js's own docs are: no AGENTS.md written beside it.
  agentRules: false,
  experimental: { agentUpgrade: false },
  reactCompiler: true,
  outputFileTracingRoot: root,
  turbopack: { root },
  // The file docs/getting-started.md is the home page: its address as a guide leads there.
  redirects: async () => [
    { source: "/guides/getting-started.md", destination: "/index.md", permanent: true },
    { source: "/guides/getting-started", destination: "/", permanent: true },
  ],
  rewrites: async () => ({
    beforeFiles: [
      { source: "/", has, destination: "/md/index" },
      { source: `/:section(${SECTIONS})`, has, destination: "/md/:section" },
      { source: `/:section(${SECTIONS})/:page([\\w-]+)`, has, destination: "/md/:section/:page" },
    ],
    // After the files: igdb.md is one of them.
    afterFiles: [{ source: "/:page*.md", destination: "/md/:page*" }],
    fallback: [],
  }),
};

export default config;
