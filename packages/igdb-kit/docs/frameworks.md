# Frameworks

The query is the same in every framework. What changes is where the key is read, and which file asks IGDB. Each app of this page was run as it is written, in development and once built, on 25 December 2026. [Next.js](nextjs.md) has a guide of its own.

| Framework | Reads the key from | Asks for the game in |
|---|---|---|
| [Nuxt](#nuxt) 4.7 | `process.env` | a route of `server/api` |
| [SvelteKit](#sveltekit) 3.7 | `$app/env/private` | `load`, in `+page.server.ts` |
| [Astro](#astro) 7.5 | `astro:env/server` | the page |
| [React Router](#react-router) 8.5 | `process.env` | the route's `loader` |
| [Hono](#hono) 5.0 | `process.env` | the route |
| [Express](#express) 5.3 | `process.env` | the route |
| [Cloudflare Workers](#cloudflare-workers) | `cloudflare:workers` | the route, with a client of its own |
| [React with Vite](#react-with-vite) | `process.env`, on your server | the component, through your server |

## The same file everywhere

Put [your key](raw-api.md#get-a-key) in `.env`, and keep that file out of git:

```sh
# .env
TWITCH_CLIENT_ID=…
TWITCH_CLIENT_SECRET=…
```

That file is for your computer: online, give both names to your host. Never start them with `VITE_`, `PUBLIC_` or `NUXT_PUBLIC_`, which send a value to the browser.

Then write one file for IGDB, which stays on the server:

```ts
// igdb.ts
import { createIGDB, imageUrl } from "igdb-kit";

export const igdb = createIGDB({
  clientId: process.env.TWITCH_CLIENT_ID!,
  clientSecret: process.env.TWITCH_CLIENT_SECRET!,
});

export async function getGame(slug: string) {
  const game = await igdb.games
    .select("name", "summary", "cover.image_id")
    .where((g) => g.slug.eq(slug))
    .cache(24 * 3600_000) // a day, in milliseconds
    .first();
  return game && { ...game, cover: imageUrl(game.cover?.image_id, "cover_big") };
}
```

The slug is the end of the game's address on igdb.com, such as `the-witcher-3-wild-hunt`. `getGame()` gives `null` when no game has it.

Call it from as many components as you like: queries asked at the same moment leave together. A page of twenty cards, each with its own `getGame()`, sends 2 requests to IGDB. In a framework that is not below, call it wherever your code runs on the server.

## Nuxt

The file goes in `server/utils/igdb.ts`: every route of the server then has `getGame()`, without an import.

```ts
// server/api/games/[slug].get.ts
export default defineEventHandler(async (event) => {
  const game = await getGame(getRouterParam(event, "slug")!);
  if (!game) throw createError({ status: 404 });
  return game;
});
```

```vue
<!-- app/pages/games/[slug].vue -->
<script setup lang="ts">
const route = useRoute();
const { data: game } = await useFetch(`/api/games/${route.params.slug}`);
if (!game.value) throw createError({ status: 404 });
</script>

<template>
  <main v-if="game">
    <img v-if="game.cover" :src="game.cover" alt="" width="264" height="352" />
    <h1>{{ game.name }}</h1>
    <p>{{ game.summary }}</p>
  </main>
</template>
```

## SvelteKit

SvelteKit does not put `.env` in `process.env`. Declare both names, and it refuses them in the browser's code:

```ts
// src/env.ts
import { defineEnvVars } from "@sveltejs/kit/env";

export const variables = defineEnvVars({
  TWITCH_CLIENT_ID: {},
  TWITCH_CLIENT_SECRET: {},
});
```

The file goes in `src/lib/server/igdb.ts`, and starts like this:

```ts
// src/lib/server/igdb.ts
import { TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET } from "$app/env/private";
import { createIGDB, imageUrl } from "igdb-kit";

export const igdb = createIGDB({
  clientId: TWITCH_CLIENT_ID,
  clientSecret: TWITCH_CLIENT_SECRET,
});
```

```ts
// src/routes/games/[slug]/+page.server.ts
import { error } from "@sveltejs/kit";
import { getGame } from "#lib/server/igdb.ts";

export async function load({ params }) {
  const game = await getGame(params.slug);
  if (!game) error(404);
  return { game };
}
```

```svelte
<!-- src/routes/games/[slug]/+page.svelte -->
<script lang="ts">
  const { data } = $props();
</script>

<img src={data.game.cover} alt="" width="264" height="352" />
<h1>{data.game.name}</h1>
<p>{data.game.summary}</p>
```

With SvelteKit 2, leave out `src/env.ts`, take `env` from `$env/dynamic/private`, and write `$lib/server/igdb` for `#lib/server/igdb.ts`.

## Astro

Astro builds its pages ahead. To ask IGDB at each visit, give it a server, here Node's, and declare both names:

```js
// astro.config.mjs
import node from "@astrojs/node";
import { defineConfig, envField } from "astro/config";

const secret = envField.string({ context: "server", access: "secret" });

export default defineConfig({
  adapter: node({ mode: "standalone" }),
  env: { schema: { TWITCH_CLIENT_ID: secret, TWITCH_CLIENT_SECRET: secret } },
});
```

The file goes in `src/lib/igdb.ts`, and starts like this:

```ts
// src/lib/igdb.ts
import { TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET } from "astro:env/server";
import { createIGDB, imageUrl } from "igdb-kit";

export const igdb = createIGDB({
  clientId: TWITCH_CLIENT_ID,
  clientSecret: TWITCH_CLIENT_SECRET,
});
```

```astro
---
// src/pages/games/[slug].astro
import { getGame } from "../../lib/igdb";

export const prerender = false;

const game = await getGame(Astro.params.slug!);
if (!game) return new Response(null, { status: 404 });
---
<img src={game.cover} alt="" width="264" height="352" />
<h1>{game.name}</h1>
<p>{game.summary}</p>
```

For pages built ahead, leave out the adapter, and list the slugs in `getStaticPaths()` in place of `prerender`: IGDB is asked once, when you build. Never read the secret from `import.meta.env`, which writes it in the files Astro builds.

## React Router

The file goes in `app/igdb.server.ts`: `.server` in its name keeps it out of the browser.

```tsx
// app/routes/game.tsx
import { data } from "react-router";
import { getGame } from "../igdb.server";
import type { Route } from "./+types/game";

export async function loader({ params }: Route.LoaderArgs) {
  const game = await getGame(params.slug);
  if (!game) throw data(null, 404);
  return game;
}

export default function Game({ loaderData: game }: Route.ComponentProps) {
  return (
    <main>
      <img src={game.cover} alt="" width={264} height={352} />
      <h1>{game.name}</h1>
      <p>{game.summary}</p>
    </main>
  );
}
```

```ts
// app/routes.ts
import { type RouteConfig, route } from "@react-router/dev/routes";

export default [route("games/:slug", "routes/game.tsx")] satisfies RouteConfig;
```

## Hono

Put both files side by side, and run `node --env-file=.env index.ts`, from Node 22.18, or `bun index.ts`:

```ts
// index.ts
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { getGame } from "./igdb.ts";

const app = new Hono();

app.get("/games/:slug", async (c) => {
  const game = await getGame(c.req.param("slug"));
  return game ? c.json(game) : c.notFound();
});

serve({ fetch: app.fetch, port: 3000 });
```

## Express

The same two files, run the same way:

```ts
// index.ts
import express from "express";
import { getGame } from "./igdb.ts";

const app = express();

app.get("/games/:slug", async (req, res) => {
  const game = await getGame(req.params.slug);
  if (game) res.json(game);
  else res.sendStatus(404);
});

app.listen(3000);
```

Express 5 answers 500 when IGDB fails. With Express 4, the server stops: put `getGame()` in a `try`.

## Cloudflare Workers

A request cannot use what another one opened: each makes its own client. The token and the answers are plain data, and stay outside for the next visitors. The file starts like this, and `getGame()` asks `igdb().games`:

```ts
// src/igdb.ts
import { env } from "cloudflare:workers";
import { createIGDB, imageUrl, memoryCache, memoryTokenStore } from "igdb-kit";

const tokenStore = memoryTokenStore();
const cache = memoryCache();

export const igdb = () =>
  createIGDB({
    clientId: env.TWITCH_CLIENT_ID,
    clientSecret: env.TWITCH_CLIENT_SECRET,
    tokenStore,
    cache,
  });
```

The route is the one of [Hono](#hono), without its server:

```ts
// src/index.ts
import { Hono } from "hono";
import { getGame } from "./igdb";

const app = new Hono();

app.get("/games/:slug", async (c) => {
  const game = await getGame(c.req.param("slug"));
  return game ? c.json(game) : c.notFound();
});

export default app;
```

Online, both names are [secrets of the Worker](https://developers.cloudflare.com/workers/configuration/secrets/). Nuxt, SvelteKit, Astro and React Router run on Workers too: change their file this way, and keep how it reads the key. For many visitors, [share the queue](production.md#serverless).

## React with Vite

IGDB does not answer browsers, and your secret must not reach one: the app needs a server. This one lends its key for the endpoints you list, and serves the site once built. In development, run it beside Vite with `node --env-file=.env server.ts`:

```ts
// server.ts
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { igdbProxy } from "igdb-kit/proxy";
import { igdb } from "./igdb.ts";

const proxy = igdbProxy({ igdb, endpoints: ["games"], maxLimit: 50 });
const app = new Hono();

app.post("/api/igdb/*", (c) => proxy(c.req.raw));
app.use(serveStatic({ root: "./dist" }));

serve({ fetch: app.fetch, port: 3000 });
```

```ts
// vite.config.ts
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": "http://localhost:3000" } }, // in development
});
```

A component then writes its query as on the server, with the same types. [TanStack Query](https://tanstack.com/query) keeps the answer:

```tsx
// src/game.tsx
import { useQuery } from "@tanstack/react-query";
import { createIGDB, imageUrl } from "igdb-kit";

const igdb = createIGDB({ proxyUrl: "/api/igdb" });

async function getGame(slug: string) {
  return igdb.games
    .select("name", "summary", "cover.image_id")
    .where((g) => g.slug.eq(slug))
    .first();
}

export function Game({ slug }: { slug: string }) {
  const { data: game, isPending, isError } = useQuery({
    queryKey: ["game", slug],
    queryFn: () => getGame(slug),
  });
  if (isPending) return <p>Loading…</p>;
  if (isError) return <p>The game could not be loaded.</p>;
  if (!game) return <p>No game has this name.</p>;

  const cover = imageUrl(game.cover?.image_id, "cover_big");
  return (
    <main>
      <img src={cover} alt="" width={264} height={352} />
      <h1>{game.name}</h1>
      <p>{game.summary}</p>
    </main>
  );
}
```

Vue, Svelte and any other app that runs in the browser work the same way. Anyone who finds this address can query IGDB with your key: [the proxy's options](production.md#from-the-browser) say to whom it answers.

## Next

- [A game page](display.md): the date for the visitor's country, the stores, the age rating, the best image
- [Finding games](finding-games.md): a search box, with `searchAll()` in a route of your app
- [In production](production.md): several servers, serverless, and what to watch
