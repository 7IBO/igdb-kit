import path from "node:path";
import type { NextConfig } from "next";

const root = path.resolve(import.meta.dirname, "..");

const config: NextConfig = {
  // A plain Next server by default (next start, Vercel); the claude.ai
  // preview needs static files: PREVIEW_EXPORT=1.
  ...(process.env.PREVIEW_EXPORT ? { output: "export" as const, trailingSlash: true } : {}),
  images: { unoptimized: true },
  // Try it asks IGDB through the relay when the server has a key, and
  // answers from the captured sample otherwise.
  env: { NEXT_PUBLIC_RELAY: process.env.CLIENT_ID || process.env.TWITCH_CLIENT_ID ? "1" : "" },
  reactCompiler: true,
  outputFileTracingRoot: root,
  turbopack: { root },
};

export default config;
