import path from "node:path";
import type { NextConfig } from "next";

const root = path.resolve(import.meta.dirname, "..");

// An assistant that asks for Markdown gets it at the page's own address.
const has = [{ type: "header" as const, key: "accept", value: "(.*)text/markdown(.*)" }];
const SECTIONS = "guides|functions|reference|changelog";

const config: NextConfig = {
  images: { unoptimized: true },
  reactCompiler: true,
  outputFileTracingRoot: root,
  turbopack: { root },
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
