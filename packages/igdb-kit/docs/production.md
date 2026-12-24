# In production

One server with one client needs no more than [the first query](getting-started.md): igdb-kit keeps the token, the queue and the cache in memory. This page is for several servers, for the browser, and for what to watch.

## Before you open

- **The key stays on the server.** Nothing that holds `clientSecret` goes to the browser ([From the browser](#from-the-browser)).
- **The app has one client.** It holds the token and the queue: import the same one everywhere. On Cloudflare Workers, it is one for each request ([Serverless](#serverless)).
- **Answers are kept.** A game changes little: ask for it once a day ([Keep an answer](client.md#keep-an-answer)).
- **You know when the key stops working** ([What to watch](#what-to-watch)).
- **IGDB agrees.** For a commercial project, write to partner@igdb.com first, and say on your site that the data comes from IGDB.com ([Terms](raw-api.md#terms)).

## Several servers

IGDB counts its 4 requests a second for the key, whatever the number of servers. With Redis, they share the token, the queue and the cache:

```ts
// lib/igdb.ts
import { createIGDB } from "igdb-kit";
import { redisCache, redisLimiter, redisTokenStore } from "igdb-kit/redis";
import { createClient } from "redis";

const redis = await createClient({ url: process.env.REDIS_URL })
  .on("error", console.error)
  .connect();
const clientId = process.env.TWITCH_CLIENT_ID!;

export const igdb = createIGDB({
  clientId,
  clientSecret: process.env.TWITCH_CLIENT_SECRET!,
  tokenStore: redisTokenStore(redis, { clientId }),
  limiter: redisLimiter(redis, { clientId }),
  cache: redisCache(redis),
});
```

[ioredis](https://github.com/redis/ioredis), Bun's `RedisClient` and a function that sends one command work too. The token and the queue need Redis: while it does not answer, queries wait or fail. A cache that does not answer is skipped.

## Serverless

A serverless function starts often, in several copies. Each would ask Twitch for a new token, when a key keeps 25 at most, and send 4 requests a second of its own. Share the token and the queue through a store that all of them read, here [Upstash](https://upstash.com):

```ts
import { Redis } from "@upstash/redis";
import { createIGDB } from "igdb-kit";
import { redisCache, redisLimiter, redisTokenStore } from "igdb-kit/redis";

const redis = Redis.fromEnv();
const send = (args: string[]) => redis.exec(args as [string, ...string[]]);

export const igdb = createIGDB({
  clientId,
  clientSecret,
  tokenStore: redisTokenStore(send, { clientId }),
  limiter: redisLimiter(send, { clientId }),
  cache: redisCache(send),
});
```

Another store takes a few lines: `memoryTokenStore()` shows them for Cloudflare Workers KV.

On Cloudflare Workers, create the client inside the request, with the key from the Worker's secrets: a request cannot use what another one opened. The token and the answers are plain data, and can stay outside:

```ts
import { createIGDB, memoryCache, memoryTokenStore } from "igdb-kit";

const tokenStore = memoryTokenStore();
const cache = memoryCache();

export default {
  async fetch(request: Request, env: Env) {
    const igdb = createIGDB({
      clientId: env.TWITCH_CLIENT_ID,
      clientSecret: env.TWITCH_CLIENT_SECRET,
      tokenStore,
      cache,
    });
    const game = await igdb.games
      .select("name")
      .cache(24 * 3600_000) // a day, in milliseconds
      .findById(1942);
    return Response.json(game);
  },
};
```

Each visitor then has 4 requests a second to IGDB, and those who come together on a new copy of the Worker each ask for a token. For many visitors, share the queue and the token as above, with `Redis` from `@upstash/redis/cloudflare`: create `redisLimiter()` and `redisTokenStore()` inside the request too.

## From the browser

IGDB does not answer browsers, and your secret must not reach one. For a search box, a route of your own that calls igdb-kit is enough. To write any query in the browser, with the same types, add a proxy:

```ts
// app/api/igdb/[...path]/route.ts
import { igdbProxy } from "igdb-kit/proxy";
import { igdb } from "@/lib/igdb";

export const POST = igdbProxy({
  igdb,
  endpoints: ["games", "covers", "platforms", "genres"], // all of them without this line
  maxLimit: 50,
  cacheTtlMs: 5 * 60_000, // 5 minutes
});
```

```ts
// lib/browser.ts
import { createIGDB } from "igdb-kit";

export const igdb = createIGDB({ proxyUrl: "/api/igdb" });
```

Anyone who finds this address can query IGDB with your key: `endpoints` and `maxLimit` bound what they ask, and `authorize` refuses a request, such as one without a session.

## What to watch

```ts
import { createIGDB } from "igdb-kit";

const igdb = createIGDB({
  clientId,
  clientSecret,
  hooks: {
    onRequest: (r) => {
      console.log(r.path, r.status, `${r.durationMs} ms`, r.cached ? "cached" : "");
    },
    onAuthError: ({ error, expiresAt }) => {
      alertMe(error.message, expiresAt); // send yourself a message
    },
  },
});
```

Set an alert on `onAuthError` first: Twitch refuses the key, often because its secret was changed. `expiresAt` says until when your app still works, in milliseconds, or is `null` when it no longer does.

## Next

- [Local copy](local-copy.md): IGDB in your own database, for an app that asks for more than 4 requests a second
- [Limits, errors and cache](client.md): each limit, and each error with its cause
- [Next.js](nextjs.md): a page for each game, asked once a day
