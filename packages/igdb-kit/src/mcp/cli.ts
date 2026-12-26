#!/usr/bin/env node
// `npx igdb-kit mcp`: the MCP server over stdio, with the Twitch credentials of the environment.

import { createRequire } from "node:module";
import { createInterface } from "node:readline";
import type { IGDBClient } from "../client";
import { createIGDB } from "../create";
import { createMcpServer } from "./server";
import { serveLines } from "./stdio";

function version(): string {
  try {
    return (createRequire(import.meta.url)("../package.json") as { version: string }).version;
  } catch {
    return "0.0.0";
  }
}

const [command] = process.argv.slice(2);
if (command !== "mcp") {
  process.stderr.write(
    "Usage: igdb-kit mcp   (an MCP server over stdio; needs TWITCH_CLIENT_ID and TWITCH_CLIENT_SECRET)\n",
  );
  process.exit(command === undefined || command === "--help" ? 0 : 1);
}
const clientId = process.env.TWITCH_CLIENT_ID?.trim();
const clientSecret = process.env.TWITCH_CLIENT_SECRET?.trim();
if (!clientId || !clientSecret) {
  const missing = [clientId ? [] : "TWITCH_CLIENT_ID", clientSecret ? [] : "TWITCH_CLIENT_SECRET"].flat();
  process.stderr.write(
    `igdb-kit mcp got no ${missing.join(" and no ")}: write them in the "env" of this server, as in ` +
      "https://igdb-kit.7ibo.dev/guides/mcp#to-read-igdb-the-mcp-server\n",
  );
  process.exit(1);
}
let igdb: IGDBClient;
try {
  igdb = createIGDB({ clientId, clientSecret, cacheTtlMs: 10 * 60_000 });
} catch (error) {
  process.stderr.write(`igdb-kit mcp: ${error instanceof Error ? error.message : error}\n`);
  process.exit(1);
}
const server = createMcpServer(igdb, { version: version() });
await serveLines(
  server,
  createInterface({ input: process.stdin, crlfDelay: Number.POSITIVE_INFINITY }),
  (line) => process.stdout.write(`${line}\n`),
);
