# With an AI

An assistant needs two things: igdb-kit's docs to write the right code, and IGDB's data to answer questions about games.

## To write code

Add this to the `AGENTS.md` or `CLAUDE.md` of your project. The docs are in the npm package, at the version you installed:

```md
IGDB goes through igdb-kit. Before writing or changing code that uses it,
read node_modules/igdb-kit/llms.txt, then the guide it names for the task.
```

An assistant without your project reads them here:

| Address | What it holds |
|---|---|
| [llms.txt](https://igdb-kit.7ibo.dev/llms.txt) | The rules to know first, ten common tasks, and where the guides, the functions and the endpoints are |
| Any page, with `.md` after its address | The same page in Markdown, such as [guides/releases.md](https://igdb-kit.7ibo.dev/guides/releases.md) |
| [llms-full.txt](https://igdb-kit.7ibo.dev/llms-full.txt) | Every guide in one file |
| [functions.md](../functions.md) | Every function of igdb-kit in a line, by what it is for |
| [igdb.md](../igdb.md) | IGDB's API without igdb-kit: how to write a query, each endpoint with its fields, the ids of the fixed values |
| [openapi.json](https://igdb-kit.7ibo.dev/openapi.json) | IGDB's API in OpenAPI 3.1, for Postman or a client generator |

`igdb.md` and `openapi.json` are for a project in another language. The package holds `llms.txt`, `functions.md` and `igdb.md` too.

## To read IGDB: the MCP server

`npx igdb-kit mcp` gives an assistant IGDB's data over [MCP](https://modelcontextprotocol.io), with your own Twitch key. It only reads.

In Claude Code, `--scope user` makes it available in every project:

```sh
claude mcp add igdb --scope user --env TWITCH_CLIENT_ID=… --env TWITCH_CLIENT_SECRET=… -- npx -y igdb-kit mcp
```

Claude Desktop (Settings, Developer, Edit Config), Cursor (`~/.cursor/mcp.json`) and most others take this block:

```json
{
  "mcpServers": {
    "igdb": {
      "command": "npx",
      "args": ["-y", "igdb-kit", "mcp"],
      "env": { "TWITCH_CLIENT_ID": "…", "TWITCH_CLIENT_SECRET": "…" }
    }
  }
}
```

It needs Node.js 20 or later on the `PATH` of the app that starts it, which can differ from the one of your terminal.

| Tool | What it does |
|---|---|
| `search_games` | Finds games by title or part of it, in any language, without mods, DLCs, bundles and editions unless `include_all` asks for them |
| `get_game` | One game by id or slug: dates, platforms, studios, genres, series, rating, websites, time to beat |
| `upcoming_releases` | The games released in a window of up to 92 days, by platform |
| `popular_games` | A ranking: `IGDBPlaying`, `IGDBVisits`, `SteamGlobalTopSellers`… |
| `query` | Any query in Apicalypse, with the number of matches |
| `describe_endpoint` | The endpoints, or the fields and named values of one |

An answer is cut at 100,000 characters, with a note that asks for fewer rows, and kept for 10 minutes. IGDB also has [an official server](https://api-docs.igdb.com), in beta, with credentials of its own.

## In your own server

`igdb-kit/mcp` exports the same server, for another transport or a client of your own:

```ts
import { createIGDB } from "igdb-kit";
import { createMcpServer } from "igdb-kit/mcp";

const igdb = createIGDB({ clientId, clientSecret });
const mcp = createMcpServer(igdb, { version: "1.0.0" });

const answer = await mcp.handle(message);
// a JSON-RPC message in, its answer out: undefined for a notification
```

`serveLines(mcp, lines, write)` is the loop over stdio. `cacheTtlMs` sets how long the answers of `get_game` and `query` are kept, 10 minutes by default. The other tools follow the `cacheTtlMs` of the client.

## Next

- [Getting started](getting-started.md): the Twitch key, and a first game from your own code
- [The raw API](raw-api.md): what an assistant writes in `query`, and how to read the answer
