# Proxy and MCP server

IGDB for a browser through your own server, and for an assistant. Imported from `igdb-kit/proxy`, but `createMcpServer()`, `serveLines()` and `MCP_PROTOCOL_VERSIONS` from `igdb-kit/mcp`.

In the guides: [From the browser](/guides/production#from-the-browser) and [With an AI](/guides/mcp).

## igdbProxy()

```ts
igdbProxy(options)
```

A fetch-style handler, `(request: Request) => Promise<Response>`, that lets a browser client (`createIGDB({ proxyUrl })`) query IGDB without seeing your credentials.

```ts
// app/api/igdb/[...path]/route.ts in Next.js
export const POST = igdbProxy({ igdb, endpoints: ["games", "platforms"] });
// In the browser
const client = createIGDB({ proxyUrl: "/api/igdb" });
```

Mount it on a catch-all route (`/api/igdb/*`): the last path segment names the endpoint (`games`, `games/count`, `multiquery`). Only Apicalypse reads are forwarded, never the webhooks API.

| Option | Type | |
|---|---|---|
| `igdb` | `IGDBClient` | The server-side client whose credentials, limiter, retries and cache the proxy uses. |
| `endpoints?` | `EndpointName[] \| ((endpoint: EndpointName) => boolean)` | Endpoints the browser may query. Default: all of them. |
| `maxLimit?` | `number` | Highest `limit` accepted in a query. Default 500, IGDB's own maximum. |
| `multiquery?` | `boolean` | Allow multiqueries, which the client sends when it batches. Default true. When false, the browser client sends its queries one by one after the first refused multiquery, or from the start with `createIGDB({ proxyUrl, multiquery: false })`. |
| `maxBodyBytes?` | `number` | Largest request body accepted, in bytes. A larger one is answered 413 as soon as it passes the limit, which the browser client splits its batches on. Default 16 KB. |
| `authorize?` | `((request: Request) => boolean \| Promise<boolean>)` | Called for every request before its body is read. Return false to answer 403 (e.g. no session cookie). |
| `allowOrigin?` | `string \| string[] \| ((origin: string) => boolean)` | Origins allowed to call the proxy from another site. Default: same origin only (no CORS headers). |
| `cacheTtlMs?` | `number` | Keep IGDB's answers in the client's cache for this long. Default: no caching. |
| `cacheControl?` | `string` | `Cache-Control` header of successful answers, e.g. `public, max-age=300`. Default: none. |

**Returns** `(request: Request) => Promise<Response>`.

A query it refuses throws a `QueryError` in the browser. When IGDB or Twitch refuses the proxy's own
credentials, it answers 502 with the error `proxy_credentials`, which the browser client throws as
an `AuthError` without retrying: a visitor can do nothing about it.

## createMcpServer()

From `igdb-kit/mcp`.

```ts
createMcpServer(igdb, { version, cacheTtlMs? })
```

An MCP server for an igdb-kit client, with the tools search_games, get_game, upcoming_releases, popular_games, query and describe_endpoint.

```ts
const mcp = createMcpServer(igdb, { version: "1.0.0" });
const answer = await mcp.handle({
  jsonrpc: "2.0",
  id: 1,
  method: "tools/list",
});
```

`npx igdb-kit@0.13 mcp` runs it over stdio.

| Option | Type | |
|---|---|---|
| `version` | `string` | Reported to the client in `initialize`. |
| `cacheTtlMs?` | `number` | How long get_game and query keep an answer in the client's cache; the client's own `cacheTtlMs` covers the other tools. Default 10 minutes, 0 for none. |

**Returns** `McpServer`:

| Key | Type | |
|---|---|---|
| `handle()` | `object` | The answer to one JSON-RPC message, or undefined for a notification or a response. |

## serveLines()

From `igdb-kit/mcp`.

```ts
serveLines({ handle() }, input, write)
```

Feeds `server` the lines of `input` and writes its answers to `write`, until `input` ends.

```ts
const lines = createInterface({ input: process.stdin });
const mcp = createMcpServer(igdb, { version: "1.0.0" });
await serveLines(mcp, lines, (line) => process.stdout.write(`${line}\n`));
```

| Option | Type | |
|---|---|---|
| `handle()` | `object` | The answer to one JSON-RPC message, or undefined for a notification or a response. |

## MCP_PROTOCOL_VERSIONS

From `igdb-kit/mcp`.

Protocol versions this server speaks, newest first.
