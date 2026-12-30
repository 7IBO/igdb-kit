/** A day in milliseconds: how long igdb-kit keeps what hardly changes, such as a genre or an id found by name. */
export const DAY_MS = 86_400_000;

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** Waits for `work`, but no longer than until `signal` aborts: the work goes on for the others. */
export function orAborted<T>(work: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (!signal) return work;
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    if (signal.aborted) onAbort();
    signal.addEventListener("abort", onAbort, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}

/** Splits a list into lists of `size`. */
export function chunk<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

/** Whether IGDB can have answered this at `path`. A proxy or a gateway can answer 200 with its own error. */
export function isAnswer(path: string, data: unknown): boolean {
  if (!path.endsWith("/count")) return Array.isArray(data);
  return typeof (data as { count?: unknown } | null)?.count === "number";
}

/** Exponential backoff with full jitter: random delay in [0, min(cap, base * 2^attempt)]. */
export function backoffDelay(attempt: number, base = 250, cap = 8_000): number {
  return Math.random() * Math.min(cap, base * 2 ** attempt);
}

/**
 * The body of a request as text, or `undefined` when it has more than `maxBytes` bytes. Reading stops
 * there, so a sender cannot make the server hold a body of any size.
 */
export async function readBodyCapped(request: Request, maxBytes: number): Promise<string | undefined> {
  if (Number(request.headers.get("content-length")) > maxBytes) return undefined;
  if (request.body === null) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      reader.cancel().catch(() => {});
      return undefined;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

/**
 * `error` of igdbProxy's 503 when IGDB or Twitch refuses its own credentials: the browser client
 * throws an `AuthError` instead of retrying it.
 */
export const PROXY_AUTH_ERROR = "proxy_credentials";

/** `error` of igdbProxy once its own client has given up retrying: the browser client does not start again. */
export const PROXY_GAVE_UP = "proxy_gave_up";

/** The same when no answer came in time: the browser client reads a page of igdb-kit's own in halves. */
export const PROXY_TIMED_OUT = "proxy_timed_out";

/** IGDB's words, with a 504 after 29 s, for an answer that takes too long to build. */
export const TOO_LONG = "Endpoint request timed out";

/** The values that IGDB fails on with a 500, which gives no reason. */
const UNREADABLE = "a text in a list of numbers, a list on a decimal field, or a tag above 2147483647";

/** What a query is refused for when IGDB fails on it each time and not on others. */
export const failsAlone = (details: readonly { title: string; cause?: string }[]): string =>
  `IGDB answers others and fails on this one each time (500 ${details.map((d) => d.cause ?? d.title).join("; ")}). ` +
  `Look for ${UNREADABLE}`;

/** What is added to such a 500 when the time to try again ends before anyone can tell. */
export const DOWN_OR_WRONG = `IGDB is down, or the query holds a value it cannot read: ${UNREADABLE}`;

/**
 * How the reason below starts. A page reads these words in the answer of a server that can have
 * another version of igdb-kit: they never change.
 */
export const FIREWALLED = "A firewall refuses this query";

/** What a query is refused for when it gets a 403 that gives no reason, and one row does not. */
export const FIREWALL = `${FIREWALLED}: it takes texts such as "<svg>", "onclick=" or "../" for an attack`;

/** What is added to such a 403 when no row came in time to tell. */
export const KEY_OR_QUERY = "IGDB then gave no row to tell whether it refuses the key or the query";

/** A text as an error quotes it: its first 100 letters. */
export const quoted = (text: string): string =>
  JSON.stringify(text.length > 100 ? `${text.slice(0, 100)}…` : text);

/** A value as an error shows it: `the text "10"` where a number was wanted. */
export function shown(value: unknown): string {
  if (typeof value === "string") return `the text ${quoted(value)}`;
  if (typeof value === "function") return "a function";
  if (Array.isArray(value)) return "a list";
  return typeof value === "object" && value !== null ? "an object" : String(value);
}

/** What an option holds instead of a list of `known` values, as an error shows it; `undefined` when it is one. */
export function notAmong(known: readonly unknown[], values: unknown): string | undefined {
  if (!Array.isArray(values)) return shown(values);
  if (values.length === 0) return "an empty list";
  const wrong = values.filter((value) => !known.includes(value));
  return wrong.length > 0 ? shown(wrong[0]) : undefined;
}

/** `cause` of igdbProxy's refusal of a multiquery: the browser client then sends its queries alone. */
export const MULTIQUERY_REFUSED = "Multiqueries are not allowed";

/** `cause` of igdbProxy's refusal of a `limit` above its own: the browser client then asks for fewer rows at once. */
export const LIMIT_REFUSED = /^limit \d+ is above this proxy's maximum of (\d+)$/;
