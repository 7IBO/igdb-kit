import path from "node:path";
import type { NextConfig } from "next";

const root = path.resolve(import.meta.dirname, "..");

const config: NextConfig = {
  images: { unoptimized: true },
  reactCompiler: true,
  outputFileTracingRoot: root,
  turbopack: { root },
};

export default config;
