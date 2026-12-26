# Webhooks

Registering webhooks with `igdb.webhooks`, and receiving what IGDB sends. Imported from `igdb-kit/webhooks`.

In the guides: [Webhooks](/guides/local-copy#webhooks).

## ensure()

```ts
ensure({ url, secret, endpoints?, operations?, routes? })
```

Registers every endpoint and operation on one handler, adding `?endpoint=…&operation=…` to its URL.

```ts
const url = "https://example.com/igdb";
await igdb.webhooks.ensure({ url, secret, endpoints: ["games", "platforms"] });
```

Call it at startup: it is safe to run again, and brings back webhooks IGDB deactivated. With
`routes`, only those pairs are registered. It never removes a webhook: pairs registered before
and no longer wanted stay until `delete()`.

It throws a `TypeError` when given both `endpoints` and `routes`, or neither, or `operations`
with `routes`. A pair given twice is registered once.

| Option | Type | |
|---|---|---|
| `url` | `string` | Base URL of your handler. `endpoint` and `operation` query parameters are added to it. |
| `secret` | `string` | Sent back in the `X-Secret` header of every delivery, so you can check it comes from IGDB. |
| `endpoints?` | `EndpointName[]` | Each of these endpoints with each of `operations`. Give `endpoints` or `routes`, not both. |
| `operations?` | `("create" \| "update" \| "delete")[]` | Default: create, update and delete. With `endpoints` only. |
| `routes?` | `{ endpoint, operation }[]` | The endpoint and operation pairs to register, such as a `webhookRouter()`'s `routes`. |

**Returns** `Webhook[]`:

| Key | Type | |
|---|---|---|
| `id` | `number` | Its id at IGDB. |
| `url` | `string` | Where IGDB sends the deliveries. |
| `operation` | `"create" \| "update" \| "delete"` | The change it reports. |
| `active` | `boolean` | IGDB deactivates a webhook after 5 failed deliveries; registering it again reactivates it. |
| `retries` | `number` | Failed deliveries in a row. |
| `secret` | `string` | What IGDB sends back in the `X-Secret` header. |
| `createdAt` | `Date` | When it was registered. |
| `updatedAt` | `Date` | When it last changed. |

## register()

```ts
register(endpoint: EndpointName, { url, secret, operation })
```

Registers a webhook.

```ts
const url = "https://example.com/igdb";
await igdb.webhooks.register("games", { url, secret, operation: "update" });
```

Registering the same URL and operation again returns the existing webhook and reactivates it if IGDB had deactivated it.

| Option | Type | |
|---|---|---|
| `url` | `string` | Where IGDB will POST. Must answer 200 within 15 s. |
| `secret` | `string` | Sent back in the `X-Secret` header of every delivery, so you can check it comes from IGDB. |
| `operation` | `"create" \| "update" \| "delete"` | The change to report: one webhook per operation. |

**Returns** `Webhook`, the same as `ensure()`.

## list()

Every webhook of your Twitch application, those IGDB deactivated included.

```ts
const off = (await igdb.webhooks.list()).filter((hook) => !hook.active);
```

**Returns** `Webhook[]`, the same as `ensure()`.

## get()

```ts
get(id: number)
```

One webhook by its id, or null.

```ts
const hook = await igdb.webhooks.get(1234);
```

**Returns** `Webhook | null`, the same as `ensure()`.

## test()

```ts
test(endpoint: EndpointName, id: number, entityId: number)
```

Asks IGDB to send the row `entityId` to the webhook now.

```ts
const report = await igdb.webhooks.test("games", hook.id, 1942);
```

Returns IGDB's report.

**Returns** `string`.

## delete()

```ts
delete(id: number)
```

Removes a webhook.

```ts
const all = await igdb.webhooks.list();
const old = all.filter((hook) =>
  hook.url.startsWith("https://old.example.com/"),
);
for (const hook of old) await igdb.webhooks.delete(hook.id);
```

Removing one that does not exist is not an error.

## webhookRouter()

```ts
webhookRouter({ secret, maxBodyBytes?, onUnhandled? })
```

A router of IGDB deliveries by endpoint and operation, each handler typed by both: a create or an update gets the row with every field, relations as ids, a delete its `{ id }`.

```ts
const hooks = webhookRouter({ secret: process.env.IGDB_WEBHOOK_SECRET! })
  .on("games", ["create", "update"], (game) => db.saveGame(game))
  .on("games", "delete", ({ id }) => db.removeGame(id));
await igdb.webhooks.ensure({
  url: "https://example.com/igdb",
  secret,
  routes: hooks.routes,
});
Bun.serve({ routes: { "/igdb": { POST: hooks.handler } } });
```

The handlers of a delivery run in the order they were added, one after the other, within the 15 s
IGDB waits for an answer. When one throws, the next do not run and the delivery is answered 500,
so that IGDB sends it again. `ensure()` removes nothing: after a pair is no longer handled, its
deliveries go to `onUnhandled` until you delete the webhook.

| Option | Type | |
|---|---|---|
| `secret` | `string` | The secret the webhooks were registered with. |
| `maxBodyBytes?` | `number` | Largest delivery body read, in bytes, as in `webhookHandler`. Default 1 MB. |
| `onUnhandled?` | `((event: WebhookEvent) => unknown)` | Called for a verified delivery no `.on()` handles, the place to log webhooks still registered for pairs you no longer handle. Such a delivery is answered 200, so that IGDB does not retry it, unless `onUnhandled` throws: then 500, and IGDB retries. |

**Returns** `WebhookRouter`.

## on()

```ts
on(endpoint: EndpointName, operation, handler)
```

Handles one endpoint's creates, updates or deletes, or several operations at once.

```ts
router
  .on("games", ["create", "update"], (game) => db.saveGame(game))
  .on("games", "delete", ({ id }) => db.removeGame(id));
```

Returns the router, so calls chain. Throws a `TypeError` for an unknown endpoint or operation, or a handler that is not a function, adding nothing.

## dispatch()

```ts
dispatch({ endpoint, operation, data })
```

Runs the handlers of an event already checked, from `parseWebhook()` (Express, Fastify).

```ts
app.post("/igdb", express.json(), async (req, res) => {
  const { headers, body, url } = req;
  try {
    await hooks.dispatch(parseWebhook({ headers, body, url }, secret));
    res.sendStatus(200);
  } catch (error) {
    res.sendStatus(error instanceof WebhookError ? (error.status ?? 400) : 500);
  }
});
```

Resolves once they have all run; rejects with the first one that throws. Bound to the router, so it can be passed on as it is.

| Option | Type | |
|---|---|---|
| `endpoint` |  | The endpoint of the row that changed: `"games"`. |
| `operation` | `"create" \| "update"` | What happened to it. |
| `data` | `{ id }` | The row, every field, its relations as ids; `{ id }` alone after a deletion. |

## webhookHandler()

```ts
webhookHandler({ secret, onEvent, maxBodyBytes? })
```

A fetch-style handler for IGDB deliveries: `(request: Request) => Promise<Response>`.

```ts
const handler = webhookHandler<"games">({
  secret: process.env.IGDB_WEBHOOK_SECRET!,
  onEvent: async (event) => {
    if (event.operation === "delete") await db.removeGame(event.data.id);
    else await db.saveGame(event.data);
  },
});
Bun.serve({ routes: { "/igdb": { POST: handler } } });
```

Plug it into `Bun.serve`, Hono (`c.req.raw`), Next.js route handlers, Deno or Cloudflare Workers. Answers 401 on a wrong secret, before reading the body; 413 on a body above `maxBodyBytes`; 400 on an unreadable delivery; 200 once `onEvent` resolves.

| Option | Type | |
|---|---|---|
| `secret` | `string` | The secret the webhooks were registered with. |
| `onEvent` | `(event: WebhookEvent) => unknown` | Called for each verified delivery. IGDB retries when this throws (the handler answers 500). |
| `maxBodyBytes?` | `number` | Largest delivery body read, in bytes; a larger one is answered 413. Default 1 MB (a row weighs a few KB). |

**Returns** `(request: Request) => Promise<Response>`.

## parseWebhook()

```ts
parseWebhook({ headers, body, url? }, secret: string)
```

Checks that a delivery comes from IGDB (its `X-Secret` header) and returns it typed by endpoint and operation.

```ts
app.post("/igdb", express.json(), (req, res) => {
  const { headers, body, url } = req;
  const event = parseWebhook(
    { headers, body, url },
    process.env.IGDB_WEBHOOK_SECRET!,
  );
  console.log(event.endpoint, event.operation, event.data.id); // "games" "update" 1942
  res.sendStatus(200);
});
```

For frameworks without fetch-style requests (Express, Fastify); otherwise use `webhookHandler`.

| Option | Type | |
|---|---|---|
| `headers` | `HeaderSource` | Request headers: a `Headers` object or Node's `req.headers`. |
| `body` | `string \| unknown` | The raw body, or the body already parsed as JSON (Express `json()`). |
| `url?` | `string` | The request URL, used when IGDB does not send `X-Endpoint` / `X-Operation`. |

**Returns** `WebhookEvent`:

| Key | Type | |
|---|---|---|
| `endpoint` |  | The endpoint of the row that changed: `"games"`. |
| `operation` | `"create" \| "update"` | What happened to it. |
| `data` | `{ id }` | The row, every field, its relations as ids; `{ id }` alone after a deletion. |
