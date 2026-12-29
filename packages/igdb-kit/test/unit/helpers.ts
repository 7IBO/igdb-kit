import { afterAll, beforeAll, type Mock, spyOn } from "bun:test";
import { createIGDB, type IGDBServerClientOptions, LocalLimiter } from "../../src";

export interface Call {
  url: string;
  body: string;
  headers: Record<string, string>;
  signal?: AbortSignal | undefined;
}

type Handler = (call: Call) => Response | Promise<Response>;

/** A fake fetch: the Twitch token endpoint always succeeds, IGDB calls go to `handler`. */
export function mockFetch(handler: Handler, onMultiquery?: (call: Call) => Response | undefined) {
  const calls: Call[] = [];
  let tokens = 0;
  const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith("https://id.twitch.tv")) {
      tokens++;
      return Response.json({ access_token: `token-${tokens}`, expires_in: 5_000_000 });
    }
    const call: Call = {
      url,
      body: String(init?.body ?? ""),
      headers: Object.fromEntries(new Headers(init?.headers).entries()),
      signal: init?.signal ?? undefined,
    };
    calls.push(call);
    if (url.endsWith("/multiquery")) return onMultiquery?.(call) ?? emulateMultiquery(call, handler);
    return handler(call);
  }) as typeof globalThis.fetch;
  return {
    fetch,
    calls,
    get tokenFetches() {
      return tokens;
    },
  };
}

export function testClient(fetch: typeof globalThis.fetch, options: Partial<IGDBServerClientOptions> = {}) {
  return createIGDB({
    clientId: "test-client",
    clientSecret: "test-secret",
    fetch,
    // A private, fast limiter so tests do not wait on the real 4 req/s quota.
    limiter: new LocalLimiter({ requestsPerSecond: 1000, maxConcurrent: 1000, rateLimitPauseMs: 1 }),
    retryTimeoutMs: 5_000,
    ...options,
  });
}

export const apicalypseError = (status: number, title: string, cause?: string) =>
  Response.json([{ title, status, ...(cause ? { cause } : {}) }], { status });

/** No answer, as from a connection that hangs: settles only when the request is aborted. */
export const noAnswer = (call: Call) =>
  new Promise<Response>((_, reject) =>
    call.signal?.addEventListener("abort", () => reject(call.signal?.reason), { once: true }),
  );

/** The gateway's answer when IGDB takes more than 29 s to build a response. */
export const endpointTimedOut = () =>
  Response.json({ message: "Endpoint request timed out" }, { status: 504 });

/** What is asked when igdb-kit wonders whether IGDB is down: one row of the same table. */
export const isProbe = (call: Call) => call.body === "limit 1;";

/**
 * In this block, the pauses take a few milliseconds and the clock moves on by the whole of them: a
 * query is refused after ten seconds or more. The block ends once no query is left in a pause: those
 * of a call that has already failed would move the clock of the next block.
 */
export function fastPauses() {
  const { setTimeout: real } = globalThis;
  const { now } = Date;
  let skipped = 0;
  let last = 0;
  const mocks: Pick<Mock<() => void>, "mockRestore">[] = [];
  beforeAll(() => {
    const wait = (run: () => void, ms = 0) => {
      last = now();
      return real(
        () => {
          skipped += ms;
          run();
        },
        Math.min(ms / 20, 5),
      );
    };
    mocks.push(
      spyOn(Date, "now").mockImplementation(() => now() + skipped),
      spyOn(globalThis, "setTimeout").mockImplementation(wait as typeof setTimeout),
    );
  });
  afterAll(async () => {
    while (now() - last < 50) await new Promise((resolve) => real(resolve, 10));
    for (const mock of mocks) mock.mockRestore();
  });
}

/** Answers a multiquery by running each block through the single-query handler, like IGDB does. */
async function emulateMultiquery(call: Call, handler: Handler): Promise<Response> {
  const blocks = [...call.body.matchAll(/query (\S+) "([^"]+)" \{ (.*?) \};/g)];
  const out: unknown[] = [];
  for (const [, path, name, body] of blocks) {
    const res = await handler({
      url: call.url.replace(/multiquery$/, path as string),
      body: body as string,
      headers: call.headers,
      signal: call.signal,
    });
    if (!res.ok) return res; // IGDB fails the whole multiquery
    const data = await res.json();
    out.push((path as string).endsWith("/count") ? { name, count: data.count } : { name, result: data });
  }
  return Response.json(out);
}

type Row = Record<string, unknown> & { id: number };

/** The table each relation field points to. */
const targets: Record<string, string> = {
  game: "games",
  games: "games",
  bundles: "games",
  parent_game: "games",
  version_parent: "games",
  collection: "collections",
  company: "companies",
  involved_companies: "involved_companies",
  parent: "companies",
  character: "characters",
  cover: "covers",
  theme: "themes",
  platform: "platforms",
  platforms: "platforms",
  genres: "genres",
  release_dates: "release_dates",
};

/**
 * A small IGDB over in-memory tables that follows relations: `where` with `path = (ids)`, `path =
 * value`, `path ~ *"text"*` (ignoring case, with `_` for a character and `%` for any), `= null`,
 * `>=` and the like joined by `&` and `|` (`collection.games = (1)` reads the collection's games),
 * `search` (rows whose names hold every word), `fields` with expanded paths (`game.name`), `sort`,
 * `limit` and `/count`.
 */
export function relationalFake(tables: Record<string, Row[]>) {
  const byId = (table: string, id: unknown) => tables[table]?.find((row) => row.id === id);
  const values = (row: Row, path: string): unknown[] => {
    const [head, ...rest] = path.split(".");
    const value = row[head as string];
    const list = (Array.isArray(value) ? value : value === undefined ? [] : [value]) as unknown[];
    if (rest.length === 0) return list;
    return list.flatMap((id) => {
      const target = byId(targets[head as string] ?? "", id);
      return target ? values(target, rest.join(".")) : [];
    });
  };
  const project = (row: Row, fields: string[], table: string): Row => {
    if (fields.includes("*")) return row;
    const out: Row = { id: row.id };
    for (const head of new Set(fields.map((f) => f.split(".")[0] as string))) {
      if (row[head] === undefined) continue;
      const inner = fields.filter((f) => f.startsWith(`${head}.`)).map((f) => f.slice(head.length + 1));
      if (inner.length === 0) {
        out[head] = row[head];
        continue;
      }
      const expand = (id: unknown) => {
        const target = byId(targets[head] ?? "", id);
        return target ? project(target, inner, targets[head] ?? table) : undefined;
      };
      const value = row[head];
      out[head] = Array.isArray(value) ? value.map(expand).filter(Boolean) : expand(value);
    }
    return out;
  };
  return mockFetch((call: Call) => {
    const path = call.url.split("/v4/")[1] ?? "";
    const [endpoint, count] = path.split("/") as [string, string | undefined];
    let rows = tables[endpoint] ?? [];
    const search = call.body.match(/search ("(?:[^"\\]|\\.)*");/)?.[1];
    if (search) {
      // Like IGDB's, it reads "7" as "VII".
      const words = (JSON.parse(search) as string).toLowerCase().replace(/\b7\b/g, "vii").split(/\s+/);
      rows = rows.filter((row) =>
        words.every((word) => `${row.name ?? ""} ${row.alternative_name ?? ""}`.toLowerCase().includes(word)),
      );
    }
    const where = call.body.match(/where (.*?);/)?.[1];
    if (where) {
      const code = where
        .replace(/([\w.]+) ~ (\*?)("(?:[^"\\]|\\.)*")(\*?)/g, 'M(r,"$1",$3,"$2$4","$2")')
        .replace(/([\w.]+) != \(([^)]*)\)/g, '!H(r,"$1",[$2])')
        .replace(/([\w.]+) = \(([^)]*)\)/g, 'H(r,"$1",[$2])')
        .replace(/([\w.]+) = (true|false|\d+)/g, 'H(r,"$1",[$2])')
        .replace(/([\w.]+) (>=|<=|>|<) (-?[\d.]+)/g, 'V(r,"$1").some((v) => v $2 $3)')
        .replace(/([\w.]+) != null/g, '(V(r,"$1").length > 0)')
        .replace(/([\w.]+) = null/g, '(V(r,"$1").length === 0)')
        // Not the "&" of a text looked for.
        .replace(/"(?:[^"\\]|\\.)*"|[&|]/g, (part) => (part === "&" || part === "|" ? part + part : part));
      const has = (row: Row, field: string, wanted: unknown[]) =>
        values(row, field).some((v) => wanted.includes(v));
      /** `stars` is where the `*` stand: "" on neither side, "**" on both; `before` whether one is before. */
      const like = (row: Row, field: string, pattern: string, stars: string, before: string) => {
        const text = pattern
          .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
          .replace(/_/g, ".")
          .replace(/%/g, ".*");
        const start = before ? "" : "^";
        const end = stars.length > before.length ? "" : "$";
        const read = new RegExp(`${start}${text}${end}`, "isu");
        return values(row, field).some((v) => typeof v === "string" && read.test(v));
      };
      const test = new Function("H", "M", "V", "r", `return ${code};`) as (
        h: typeof has,
        m: typeof like,
        v: typeof values,
        row: Row,
      ) => boolean;
      rows = rows.filter((row) => test(has, like, values, row));
    }
    if (count) return Response.json({ count: rows.length });
    const [, by, direction] = call.body.match(/sort (\w+) (asc|desc);/) ?? [];
    if (by) {
      const sign = direction === "desc" ? -1 : 1;
      const known = rows.filter((row) => row[by] !== undefined);
      // The rows without the field come last, either way.
      rows = [
        ...known.sort((a, b) => sign * (Number(a[by]) - Number(b[by]))),
        ...rows.filter((row) => row[by] === undefined),
      ];
    }
    const skipped = Number(call.body.match(/offset (\d+);/)?.[1] ?? 0);
    rows = rows.slice(skipped, skipped + Number(call.body.match(/limit (\d+);/)?.[1] ?? 10));
    const fields = call.body.match(/fields (.*?);/)?.[1]?.split(",") ?? ["id"];
    return Response.json(rows.map((row) => project(row, fields, endpoint)));
  });
}
