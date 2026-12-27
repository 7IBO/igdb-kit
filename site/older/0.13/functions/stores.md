# Cache, tokens and rate limit

Where the client keeps its answers, its token and its place in IGDB's quota: in memory by default, in Redis when several processes share them. Imported from `igdb-kit`, but `redisCache()`, `redisTokenStore()`, `redisLimiter()`, `RedisLimiter` and `redisCommand()` from `igdb-kit/redis`.

In the guides: [Keep an answer](/guides/client#keep-an-answer) and [Several servers](/guides/production#several-servers).

## memoryCache()

```ts
memoryCache({ maxEntries?, maxBytes? })
```

An in-process LRU cache.

```ts
const igdb = createIGDB({
  clientId,
  clientSecret,
  cache: memoryCache({ maxEntries: 200 }),
});
```

| Option | Type | |
|---|---|---|
| `maxEntries?` | `number` | Entries kept at most; the least recently used go first. Default 1000. |
| `maxBytes?` | `number` | Size of the entries kept at most, counted as the length of their key and JSON (about bytes); the least recently used go first. A response above a quarter of it is not kept, so that one large page does not push out everything else. Default 50,000,000. |

**Returns** `CacheStore`:

| Key | Type | |
|---|---|---|
| `get()` | `string \| null` | The value kept under the key, null or undefined when there is none or when it is too old. |
| `set()` | `void` | Keeps the value under the key for `ttlMs` milliseconds. |

## memoryTokenStore()

The default token store: the token lives in this process only, and each process asks Twitch for its own.

```ts
const tokenStore = memoryTokenStore();
const igdb = createIGDB({ clientId, clientSecret, tokenStore });
```

A store of your own has the same functions. With Cloudflare Workers KV:

```ts
const kvTokenStore = (kv: KVNamespace, key = "igdb-token"): TokenStore => ({
  get: () => kv.get<StoredToken>(key, "json"),
  set: (token) =>
    kv.put(key, JSON.stringify(token), {
      expiration: Math.floor(token.expiresAt / 1000),
    }),
  async delete(token) {
    const kept = await kv.get<StoredToken>(key, "json");
    if (kept?.token === token) await kv.delete(key);
  },
});
```

KV has no lock and takes up to a minute to show a write everywhere, so Workers that start together
may each ask for a token before they share one.

**Returns** `TokenStore`:

| Key | Type | |
|---|---|---|
| `get()` | `{ token, expiresAt } \| null` | The token last kept, or null. |
| `set()` | `void` | Keeps a new token, with `expiresAt` in milliseconds. |
| `delete()` | `void` | Removes the token, only if it is still `token` (another process may have renewed it already). |
| `lock()?` | `(() => Promise<void>) \| null` | Optional cross-process lock so only one process asks Twitch for a token. Resolves to a release function, or null if the lock is held elsewhere (the caller then waits and re-reads the store). |

## sharedLimiter()

```ts
sharedLimiter(clientId: string, { requestsPerSecond?, maxConcurrent?, maxQueueSize?, rateLimitPauseMs?, recoveryStepMs?, now? })
```

The limiter shared by every client created with the same client id in this process.

```ts
const limiter = sharedLimiter(clientId);
console.log(limiter.queued, limiter.inFlight); // 0 0
```

IGDB counts the quota per client id, so two clients must not each get 4 requests per second. The first options apply: a later client that passes other options gets a console warning, once, and the same limiter. On Cloudflare Workers, where a request cannot wait for another one's, each client has its own.

| Option | Type | |
|---|---|---|
| `requestsPerSecond?` | `number` | Request starts per sliding second. IGDB allows 4. |
| `maxConcurrent?` | `number` | Requests in flight at once. IGDB allows 8. |
| `maxQueueSize?` | `number` | Waiting requests beyond this are rejected with `QueueFullError`. Default: unbounded. |
| `rateLimitPauseMs?` | `number` | Pause applied to the whole queue after a 429, before jitter. Default 1000 ms. |
| `recoveryStepMs?` | `number` | Delay between two +1 steps when recovering the rate after a 429. Default 2000 ms. |
| `now?` | `(() => number)` | The clock, in milliseconds: for tests. Default `Date.now`. |

**Returns** `LocalLimiter`:

| Key | Type | |
|---|---|---|
| `currentRate` | `number` | Current allowed rate, lowered after 429s. |
| `queued` | `number` | Requests waiting for their turn. |
| `inFlight` | `number` | Requests sent and not answered yet. |
| `acquire()` | `() => void` | Resolves with a release function once a request may start. |
| `reportRateLimited()` | `void` | Called on a 429: pauses the queue and halves the rate. |

## redisCache()

From `igdb-kit/redis`.

```ts
redisCache(client, { prefix? })
```

Keeps cached responses in Redis, shared by every process.

```ts
const igdb = createIGDB({ clientId, clientSecret, cache: redisCache(redis) });
```

Pass it as the client's `cache` option.

| Option | Type | |
|---|---|---|
| `prefix?` | `string` | Key prefix. Default `igdb-kit`. |

**Returns** `CacheStore`, the same as `memoryCache()`.

## redisTokenStore()

From `igdb-kit/redis`.

```ts
redisTokenStore(client, { clientId, prefix? })
```

Keeps the app access token in Redis, so every process and server shares one token instead of each asking Twitch for its own (Twitch keeps only 25 active tokens per app).

```ts
const tokenStore = redisTokenStore(redis, { clientId });
const igdb = createIGDB({ clientId, clientSecret, tokenStore });
```

Includes the lock that lets a single process renew it.

| Option | Type | |
|---|---|---|
| `clientId` | `string` | The Twitch client id: one token per app. |
| `prefix?` | `string` | Key prefix. Default `igdb-kit`. |

**Returns** `TokenStore`, the same as `memoryTokenStore()`.

## redisLimiter()

From `igdb-kit/redis`.

```ts
redisLimiter(client, options)
```

The IGDB quota shared through Redis.

```ts
const igdb = createIGDB({
  clientId,
  clientSecret,
  limiter: redisLimiter(redis, { clientId }),
});
```

Pass it as the client's `limiter` option.

| Option | Type | |
|---|---|---|
| `clientId` | `string` | The Twitch client id: IGDB counts the quota per client id. |
| `prefix?` | `string` | Key prefix. Default `igdb-kit`. |
| `requestsPerSecond?` | `number` | Request starts per sliding second, across all processes. IGDB allows 4. |
| `maxConcurrent?` | `number` | Requests in flight at once, across all processes. IGDB allows 8. |
| `maxQueueSize?` | `number` | Requests waiting in this process beyond this are rejected with `QueueFullError`. Default: unbounded. |
| `rateLimitPauseMs?` | `number` | Pause applied to every process after a 429, before jitter. Default 1000 ms. |
| `recoveryStepMs?` | `number` | Delay between two +1 steps when recovering the rate after a 429. Default 2000 ms. |
| `leaseMs?` | `number` | How long a slot counts as in flight if its process dies before releasing it. Must exceed the longest request. Default 60 s. |

**Returns** `RedisLimiter`:

| Key | Type | |
|---|---|---|
| `queued` | `number` | Requests waiting for their turn in this process. |
| `acquire()` | `() => void` | Resolves with a release function once a request may start. |
| `reportRateLimited()` | `void` | Called on a 429: pauses every process and halves the rate. |

## LocalLimiter

Sliding-window limiter (N starts per second) combined with a concurrency cap.

After a 429 it pauses the whole queue and halves the rate, then raises it back one step at a time (AIMD): IGDB sends no Retry-After header, and a 429 under our own limit means another consumer shares the client id.

| Property | Type | |
|---|---|---|
| `currentRate` | `number` | Current allowed rate, lowered after 429s. |
| `queued` | `number` | Requests waiting for their turn. |
| `inFlight` | `number` | Requests sent and not answered yet. |

## RedisLimiter

From `igdb-kit/redis`.

The IGDB quota (4 requests per second, 8 in flight) shared by every process through Redis, with the same pause and AIMD recovery as the local limiter.

Each process polls Redis for one waiter at a time, interactive requests first.

| Property | Type | |
|---|---|---|
| `queued` | `number` | Requests waiting for their turn in this process. |

## redisCommand()

From `igdb-kit/redis`.

```ts
redisCommand(client)
```

Turns any supported Redis client into a raw command function: ioredis, node-redis, Bun's `RedisClient`, or a function of yours that sends one raw command.

```ts
const send = redisCommand(redis);
await send(["GET", "my-key"]);
```

**Returns** `RedisCommand`.
