# Errors

Every error of a request is an `IGDBError`, so one `catch` tells them from yours. Imported from `igdb-kit`, but `WebhookError` from `igdb-kit/webhooks`.

In the guides: [Errors](/guides/client#errors).

## IGDBError

Base class of every error of a request, whether IGDB, Twitch or igdb-kit refuses it.

```ts
try {
  const game = await igdb.games.select("name").findByIdOrThrow(id);
} catch (error) {
  if (error instanceof NotFoundError) console.log("No game has this id");
  else if (error instanceof IGDBError) console.error(error.name, error.status, error.query);
  else throw error;
}
```

Thrown itself for an answer that is not IGDB's, such as a page of HTML at `proxyUrl`.

| Property | Type | |
|---|---|---|
| `status` | `number` | The HTTP status, when IGDB, Twitch or a proxy answered. |
| `details` | `{ title, status, cause, details }[]` | What IGDB says of the error, one entry per problem; empty when it says nothing. |
| `query` | `string` | The Apicalypse text of the failing request, when there is one. |
| `endpoint` | `string` | The endpoint asked, when there is one: `"games"`. |

## QueryError

The query was rejected: invalid field, syntax error, `limit` above 500, too many multiquery blocks.

## NotFoundError

`firstOrThrow()` / `findByIdOrThrow()` found nothing, or a name passed to `developedBy()` / `publishedBy()` matches no company.

| Property | Type | |
|---|---|---|
| `suggestions` | `string[]` | For a name that matches nothing: the rows that contain it, those with the most games first. |

## RateLimitError

Still rate limited (429) when the retry budget ran out.

## QueueFullError

The request queue is full (`maxQueueSize`).

## PayloadTooLargeError

IGDB refused a size (413): the response would exceed its 10 MB cap (lower `limit` or select fewer fields), or the request body exceeds 32,000 bytes (send fewer ids).

The message says which, and for the response of a query, which `limit` should pass; `raw()` keeps IGDB's message.

| Property | Type | |
|---|---|---|
| `suggestedLimit` | `number` | For a response above 10 MB, a `limit` that should pass: from the weight of the rows of this selection read so far, else half the one refused. Undefined for a request body, a single row, or a page `searchAll()` reads to rank, whose size its `limit` does not set. |

## QueryTimeoutError

IGDB gave up on the query after about 27 s (408), typically a `where` on a deeply expanded field.

An answer too long to build ends after 29 s with a 504 instead: igdb-kit reads the pages of `iterate()`, `sync()` and `findByIds()` again in halves, and retries any other query, then throws a `NetworkError`.

## NetworkError

A 5xx or network failure, from IGDB or from Twitch's token endpoint, that persisted until the retry budget ran out.

| Property | Type | |
|---|---|---|
| `timedOut` | `boolean` | The last attempt got no answer within `attemptTimeoutMs`. |

## AuthError

Credentials are invalid or revoked, or the token was still refused after one renewal.

Through `proxyUrl`, the proxy's own credentials.

## TierError

The data exists but your API access tier does not include it (403, e.g. `content_safety_*`).

## WebhookError

From `igdb-kit/webhooks`.

Thrown by `parseWebhook` for a delivery that is not from IGDB or cannot be read.

## errorFromResponse()

```ts
errorFromResponse(status: number, bodyText: string, { endpoint?, query? })
```

Turns an IGDB error response into a typed error.

```ts
errorFromResponse(429, '{"message":"Too Many Requests"}') instanceof
  RateLimitError; // true
```

IGDB uses two shapes: an array of `{ title, status, cause }` for Apicalypse errors, and `{ message }` from the API gateway (401, 429). The status alone is not enough: a `limit` above 500 is a 403 that has nothing to do with auth.

| Option | Type | |
|---|---|---|
| `endpoint?` | `string` | The endpoint asked, kept on the error. |
| `query?` | `string` | The Apicalypse text sent, kept on the error. |

**Returns** `IGDBError`:

| Key | Type | |
|---|---|---|
| `status` | `number` | The HTTP status, when IGDB, Twitch or a proxy answered. |
| `details` | `{ title, status, cause, details }[]` | What IGDB says of the error, one entry per problem; empty when it says nothing. |
| `query` | `string` | The Apicalypse text of the failing request, when there is one. |
| `endpoint` | `string` | The endpoint asked, when there is one: `"games"`. |
