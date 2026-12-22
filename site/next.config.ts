import path from "node:path";
import type { NextConfig } from "next";

const root = path.resolve(import.meta.dirname, "..");

const config: NextConfig = {
  // A plain Next server by default (next start, Vercel); the claude.ai
  // preview needs static files: PREVIEW_EXPORT=1.
  ...(process.env.PREVIEW_EXPORT ? { output: "export" as const, trailingSlash: true } : {}),
  images: { unoptimized: true },
  reactCompiler: true,
  outputFileTracingRoot: root,
  turbopack: { root },
};

export default config;
