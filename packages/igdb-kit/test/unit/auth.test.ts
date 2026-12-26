import { describe, expect, setSystemTime, spyOn, test } from "bun:test";
import { AuthError, createIGDB, memoryTokenStore, NetworkError } from "../../src";
import { sharedLimiter } from "../../src/core/limiter";
import { apicalypseError, mockFetch, testClient } from "./helpers";

/** Twitch's token endpoint answering `status`, and IGDB answering every query; counts the token requests. */
function twitch(status: () => number) {
  const calls = { tokens: 0 };
  const fetch = (async (input: string | URL | Request) => {
    if (!String(input).startsWith("https://id.twitch.tv")) return Response.json([{ id: 1 }]);
    calls.tokens++;
    return status() === 200
      ? Response.json({ access_token: `token-${calls.tokens}`, expires_in: 5_000_000 })
      : Response.json({ status: status(), message: "invalid client secret" }, { status: status() });
  }) as typeof globalThis.fetch;
  return { fetch, calls };
}

describe("the key", () => {
  // biome-ignore lint/suspicious/noExplicitAny: what a file that is not type-checked can pass.
  const create = createIGDB as (options?: any) => unknown;

  test("a client without it says what is missing as soon as it is created, and where to get one", () => {
    const of = (options?: object | null) => {
      try {
        create(options);
        return undefined;
      } catch (error) {
        expect(error).toBeInstanceOf(AuthError);
        return (error as AuthError).message;
      }
    };
    const both = of({});
    expect(both).toBe(
      "createIGDB() got no clientId and no clientSecret. Are the environment variables set where this code runs? " +
        "Node.js reads a .env file only with --env-file=.env. " +
        "How to get a key: https://igdb-kit.7ibo.dev/guides/raw-api#get-a-key",
    );
    expect(of()).toBe(both);
    expect(of(null)).toBe(both);
    expect(of({ clientId: undefined, clientSecret: undefined })).toBe(both);
    expect(of({ clientId: "", clientSecret: " \n" })).toBe(both);
    expect(of({ clientId: "id" })).toStartWith("createIGDB() got no clientSecret. ");
    expect(of({ clientId: "id", clientSecret: undefined, accessToken: undefined })).toStartWith(
      "createIGDB() got no clientSecret. ",
    );
    expect(of({ clientSecret: "secret" })).toStartWith("createIGDB() got no clientId. ");
    expect(of({ clientId: "id", accessToken: "" })).toStartWith("createIGDB() got no accessToken. ");
    expect(of({ accessToken: "token" })).toStartWith("createIGDB() got no clientId. ");
    expect(of({ clientId: "id", accessToken: "token" })).toBeUndefined();
    expect(of({ clientId: "id", clientSecret: "secret" })).toBeUndefined();
    expect(of({ proxyUrl: "/api/igdb" })).toBeUndefined();
  });

  test("what is no text is refused without showing it, and so is a text that no header takes", () => {
    const of = (...args: unknown[]) => {
      try {
        (create as (...args: unknown[]) => unknown)(...args);
        return undefined;
      } catch (error) {
        expect(error).toBeInstanceOf(AuthError);
        return (error as AuthError).message;
      }
    };
    // igdb-api-node takes two texts.
    const object =
      "createIGDB() takes an object: createIGDB({ clientId, clientSecret }), or createIGDB({ clientId, accessToken })";
    expect(of("s3cret-id", "s3cret-token")).toBe(object);
    expect(of(() => ({ clientId: "s3cret-id" }))).toBe(object);
    const kinds: [unknown, string][] = [
      [51966, "a number"],
      [["s3cret"], "a list"],
      [{ value: "s3cret" }, "an object"],
      [Promise.resolve("s3cret"), "a promise: await it first"],
      // A query can be awaited too, and is no Promise.
      [testClient(twitch(() => 200).fetch).games.limit(1), "a promise: await it first"],
      [() => "s3cret", "a function"],
      [true, "a boolean"],
    ];
    for (const [value, kind] of kinds) {
      expect(of({ clientId: value, clientSecret: "secret" })).toBe(
        `createIGDB() takes a text as clientId, got ${kind}`,
      );
      expect(of({ clientId: "id", clientSecret: value })).toBe(
        `createIGDB() takes a text as clientSecret, got ${kind}`,
      );
      expect(of({ clientId: "id", accessToken: value })).toBe(
        `createIGDB() takes a text as accessToken, got ${kind}`,
      );
    }
    for (const value of ["s3\ncret", "s3\tcret", "s3\u0000cret", "s3cret\u2019"])
      expect(of({ clientId: "id", accessToken: value })).toBe(
        "createIGDB(): accessToken holds a line break or a letter that no key has",
      );
  });

  test("in a browser, a client without a key is told to go through a proxy", () => {
    const page = globalThis as { document?: unknown };
    page.document = {};
    try {
      for (const options of [undefined, {}, { clientId: "id", clientSecret: "secret" }])
        expect(() => create(options)).toThrow("Pass proxyUrl to go through your own proxy");
    } finally {
      delete page.document;
    }
  });

  test("two clients of one key share its rate limit, whatever is around it", async () => {
    const { fetch, calls } = mockFetch(() => Response.json([{ id: 1 }]));
    const token = { accessToken: "token", fetch, multiquery: false };
    const clients = ["one-key", " one-key\n"].map((clientId) => createIGDB({ ...token, clientId }));
    const spy = spyOn(sharedLimiter("one-key"), "acquire");
    await Promise.all(clients.map((igdb) => igdb.games.limit(1).execute()));
    expect(calls).toHaveLength(2);
    expect(spy).toHaveBeenCalledTimes(2);
    spy.mockRestore();
  });

  test("a line break or a space around it is left out, as a command or a file can add one", async () => {
    const sent: { body: string; id: string | null; token: string | null }[] = [];
    const fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      sent.push({
        body: String(init?.body),
        id: headers.get("client-id"),
        token: headers.get("authorization"),
      });
      return Response.json(
        sent.length === 1 ? { access_token: "token", expires_in: 5_184_000 } : [{ id: 1 }],
      );
    }) as typeof globalThis.fetch;
    const query = "limit 1;";
    await testClient(fetch, { clientId: "id\n", clientSecret: " secret\r\n" }).games.limit(1);
    expect(sent).toEqual([
      { body: "client_id=id&client_secret=secret&grant_type=client_credentials", id: null, token: null },
      { body: query, id: "id", token: "Bearer token" },
    ]);
    await testClient(fetch, { clientId: "id", clientSecret: undefined, accessToken: " own\n" }).games.limit(
      1,
    );
    expect(sent[2]).toEqual({ body: query, id: "id", token: "Bearer own" });
  });

  test("when Twitch refuses it, the error gives Twitch's words and where to compare the key", async () => {
    const { fetch } = twitch(() => 403);
    const error = await testClient(fetch)
      .games.limit(1)
      .execute()
      .catch((e) => e);
    expect(error).toBeInstanceOf(AuthError);
    expect(error.status).toBe(403);
    expect(error.message).toBe(
      "Twitch refused the key (403, invalid client secret). Compare it with your application's, " +
        "where a new secret cancels the one before: https://dev.twitch.tv/console/apps",
    );
    const long = (async () =>
      Response.json({ status: 400, message: "x".repeat(50_000) }, { status: 400 })) as never;
    await expect(testClient(long).games.limit(1).execute()).rejects.toThrow(
      `Twitch refused the key (400, ${"x".repeat(200)}). `,
    );
  });

  test("an answer that is not Twitch's does not blame the key", async () => {
    // Something between here and Twitch can answer in its place, with a page of its own.
    const page = `<html>${"Blocked ".repeat(1_000)}</html>`;
    const of = async (body: string, status: number) => {
      const fetch = (async () => new Response(body, { status })) as never;
      const error = await testClient(fetch)
        .games.limit(1)
        .execute()
        .catch((e) => e);
      expect(error).toBeInstanceOf(AuthError);
      expect(error.status).toBe(status);
      return error.message;
    };
    const between = (status: number) =>
      `The token request got a ${status} that does not look like Twitch's, perhaps from a proxy or a firewall in between`;
    expect(await of(page, 403)).toBe(`${between(403)}: ${page.slice(0, 200)}`);
    expect(await of("404 page not found\n", 404)).toBe(`${between(404)}: 404 page not found`);
    expect(await of("", 403)).toBe(between(403));
    const random = spyOn(Math, "random").mockReturnValue(0); // no wait between tries
    try {
      // JSON too, unless it repeats the status as Twitch does. The page of a public network is a 200.
      for (const [body, status] of [
        ['{"message":"Forbidden"}', 403],
        ['{"message":"Missing Authentication token"}', 403],
        ['{"status":401,"message":"Forbidden"}', 403],
        ['{"status":400,"message":{"text":"no"}}', 400],
        ["null", 400],
        ["<html>Sign in to the Wi-Fi</html>", 200],
        ['{"status":"ok"}', 200],
        ['{"status":200,"message":"OK"}', 200],
      ] as const)
        expect(await of(body, status)).toBe(`${between(status)}: ${body}`);
      // A token that something wrapped or cut is not shown.
      for (const body of ['{"data":{"access_token":"s3cret"}}', '{"access_token":"s3cret","expi'])
        expect(await of(body, 200)).toBe(between(200));
    } finally {
      random.mockRestore();
    }
  });

  test("a page in place of the token is asked for again, 3 times at most", async () => {
    const random = spyOn(Math, "random").mockReturnValue(0); // no wait between tries
    try {
      const page = "<html>Sign in to the Wi-Fi</html>";
      const answers = ["", '{"access_token":"tok', page, '{"access_token":"token","expires_in":5000000}'];
      let asked = 0;
      const fetch = (async (input: string | URL | Request) =>
        String(input).startsWith("https://id.twitch.tv")
          ? new Response(answers[asked++] ?? page)
          : Response.json([{ id: 1 }])) as typeof globalThis.fetch;
      const refused: unknown[] = [];
      const options = { hooks: { onAuthError: ({ error }: { error: unknown }) => refused.push(error) } };
      expect(await testClient(fetch, options).games.limit(1)).toEqual([{ id: 1 }]);
      expect(asked).toBe(4);
      expect(refused).toEqual([]);
      await expect(testClient(fetch, options).games.limit(1).execute()).rejects.toBeInstanceOf(AuthError);
      expect(asked).toBe(8);
      expect(refused).toHaveLength(1);
    } finally {
      random.mockRestore();
    }
  });

  test("a Twitch that asks to wait has not refused the key", async () => {
    const server: ReturnType<typeof twitch> = twitch(() => (server.calls.tokens === 1 ? 429 : 200));
    expect(await testClient(server.fetch).games.limit(1)).toEqual([{ id: 1 }]);
    expect(server.calls.tokens).toBe(2);
  });

  test("a refused accessToken says what can be wrong with it", async () => {
    const mock = mockFetch(() =>
      Response.json(
        { message: "Authorization Failure. Have you tried:", "Tip 1": "Ensure you are sending…" },
        { status: 401 },
      ),
    );
    const refused = (options: object) =>
      testClient(mock.fetch, options)
        .games.limit(1)
        .execute()
        .catch((e) => e);
    const own = await refused({ clientSecret: undefined, accessToken: "s3cret" });
    expect(own).toBeInstanceOf(AuthError);
    expect(own.status).toBe(401);
    expect(own.endpoint).toBe("games");
    expect(own.message).toBe(
      "IGDB refused the accessToken on games: it has expired, or belongs to another clientId. " +
        "Give the clientSecret instead, and igdb-kit renews the token itself",
    );
    // With a secret, the token was renewed and refused again.
    expect((await refused({})).message).toBe("Authentication failed on games: Authorization Failure");
    // Another refusal is not the token's.
    const wrong = mockFetch(() => apicalypseError(400, "Syntax Error"));
    const other = testClient(wrong.fetch, { clientSecret: undefined, accessToken: "s3cret" });
    await expect(other.games.where("name = x").execute()).rejects.toThrow("Syntax Error");
  });
});

describe("tokens", () => {
  /** Twitch not answering its first `silent` requests, and when each of them left. */
  const silentTwitch = (silent: number) => {
    const asked: number[] = [];
    const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      if (!String(input).startsWith("https://id.twitch.tv")) return Response.json([{ id: 1 }]);
      if (asked.push(Date.now()) > silent) return Response.json({ access_token: "t", expires_in: 5_000_000 });
      return new Promise<Response>((_, reject) =>
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason), { once: true }),
      );
    }) as typeof globalThis.fetch;
    return { fetch, asked };
  };

  test("a silent Twitch is given up for as long as IGDB is, then the request fails", async () => {
    const random = spyOn(Math, "random").mockReturnValue(0.02); // pauses of 10 ms, then 20 and 40
    try {
      const options = { attemptTimeoutMs: 100, retryTimeoutMs: 170 };
      const back = silentTwitch(1);
      expect(await testClient(back.fetch, options).games.limit(1)).toEqual([{ id: 1 }]);
      expect(back.asked).toHaveLength(2);
      const gone = silentTwitch(Number.POSITIVE_INFINITY);
      const error = await testClient(gone.fetch, options)
        .games.limit(1)
        .catch((e) => e);
      expect(error).toBeInstanceOf(NetworkError);
      expect(error).toMatchObject({ endpoint: "games", query: "limit 1;" });
      expect((error as Error).message).toStartWith("Could not obtain a Twitch token: ");
      // 100 ms, then the 170 ms of the budget: two more tries start in them, after 10 ms and 20.
      expect(gone.asked).toHaveLength(3);
      // Without a budget, one.
      const once = silentTwitch(Number.POSITIVE_INFINITY);
      const igdb = testClient(once.fetch, { attemptTimeoutMs: 20, retryTimeoutMs: 0 });
      await expect(igdb.games.limit(1).execute()).rejects.toBeInstanceOf(NetworkError);
      expect(once.asked).toHaveLength(1);
    } finally {
      random.mockRestore();
    }
  });

  test("Twitch is waited for 10 s at most, less when IGDB is", async () => {
    const timeout = spyOn(AbortSignal, "timeout");
    try {
      for (const [attemptTimeoutMs, wait] of [
        [undefined, 10_000],
        [60_000, 10_000],
        [5_000, 5_000],
      ] as const) {
        timeout.mockClear();
        await testClient(twitch(() => 200).fetch, { attemptTimeoutMs }).games.limit(1);
        expect(timeout.mock.calls.map(([ms]) => ms)).toEqual([wait, attemptTimeoutMs ?? 45_000]);
      }
    } finally {
      timeout.mockRestore();
    }
  });

  test("the requests that wait for a token share one try, and the pause after it", async () => {
    const random = spyOn(Math, "random").mockReturnValue(0.2); // a pause of 100 ms, then 200
    try {
      let failures = 2;
      const asked: number[] = [];
      const fetch = (async (input: string | URL | Request) => {
        if (!String(input).startsWith("https://id.twitch.tv")) return Response.json([{ id: 1 }]);
        asked.push(Date.now());
        return failures-- > 0
          ? new Response("", { status: 503 })
          : Response.json({ access_token: "t", expires_in: 5_000_000 });
      }) as typeof globalThis.fetch;
      const igdb = testClient(fetch, { autoBatch: false });
      // One every 20 ms, before, during and after the pauses.
      const visitors = Array.from({ length: 12 }, async (_, i) => {
        await new Promise((resolve) => setTimeout(resolve, i * 20));
        return igdb.games.limit(i + 1).execute();
      });
      expect(await Promise.all(visitors)).toHaveLength(12);
      expect(asked).toHaveLength(3);
      const [first, second, third] = asked as [number, number, number];
      expect(second - first).toBeGreaterThanOrEqual(99);
      expect(third - second).toBeGreaterThanOrEqual(199);
    } finally {
      random.mockRestore();
    }
  });

  test("a token that another process stores during the pause is taken, with or without a lock", async () => {
    const random = spyOn(Math, "random").mockReturnValue(0.2); // a pause of 100 ms
    try {
      let held = false;
      const lock = async () => {
        if (held) return null;
        held = true;
        return async () => {
          held = false;
        };
      };
      for (const locked of [{}, { lock }]) {
        const { fetch, calls } = twitch(() => (calls.tokens > 2 ? 200 : 503));
        const tokenStore = { ...memoryTokenStore(), ...locked };
        const query = async (startMs: number) => {
          await Bun.sleep(startMs);
          return testClient(fetch, { tokenStore }).games.limit(1);
        };
        // Twitch fails for both. The second asks for a token once the first has one.
        expect(await Promise.all([query(0), query(30)])).toEqual([[{ id: 1 }], [{ id: 1 }]]);
        expect(calls.tokens).toBe(3);
        expect(held).toBe(false);
      }
      // The same for a query that comes during the pause, after one that has given up.
      for (const locked of [{}, { lock }]) {
        const { fetch, calls } = twitch(() => (calls.tokens > 1 ? 200 : 503));
        const tokenStore = { ...memoryTokenStore(), ...locked };
        const here = testClient(fetch, { tokenStore, retryTimeoutMs: 1 });
        await expect(here.games.limit(1).execute()).rejects.toBeInstanceOf(NetworkError);
        const later = here.games.limit(1).execute();
        const elsewhere = testClient(fetch, { tokenStore }).games.limit(1).execute();
        expect(await Promise.all([later, elsewhere])).toEqual([[{ id: 1 }], [{ id: 1 }]]);
        expect(calls.tokens).toBe(2);
      }
    } finally {
      random.mockRestore();
    }
  });

  test("a store that fails is read again after a pause of the request's own", async () => {
    const random = spyOn(Math, "random").mockReturnValue(0); // pauses of 100 ms
    try {
      let reads = 0;
      const tokenStore = {
        ...memoryTokenStore(),
        get: async () => {
          reads++;
          throw new NetworkError("the store is down");
        },
      };
      const igdb = testClient(twitch(() => 200).fetch, { tokenStore, retryTimeoutMs: 350 });
      await expect(igdb.games.limit(1).execute()).rejects.toThrow("the store is down");
      expect(reads).toBeGreaterThan(2);
      expect(reads).toBeLessThan(6);
    } finally {
      random.mockRestore();
    }
  });

  test("an abort ends the wait for a token, and the pause between two tries", async () => {
    const random = spyOn(Math, "random").mockReturnValue(0.99); // a pause of 500 ms
    try {
      for (const fetch of [silentTwitch(1).fetch, twitch(() => 503).fetch]) {
        const controller = new AbortController();
        const start = Date.now();
        const answer = testClient(fetch).raw("games", "limit 1;", { signal: controller.signal });
        setTimeout(() => controller.abort(new Error("stop")), 30);
        await expect(answer).rejects.toThrow("stop");
        expect(Date.now() - start).toBeLessThan(200);
      }
    } finally {
      random.mockRestore();
    }
  });

  test("an abort while the stored token is read is heard as soon as it is", async () => {
    const { fetch } = silentTwitch(1);
    const get = async () => {
      await Bun.sleep(30);
      return null;
    };
    const controller = new AbortController();
    setTimeout(() => controller.abort(new Error("stop")), 10);
    const igdb = testClient(fetch, { tokenStore: { ...memoryTokenStore(), get }, attemptTimeoutMs: 1_000 });
    const start = Date.now();
    await expect(igdb.raw("games", "limit 1;", { signal: controller.signal })).rejects.toThrow("stop");
    expect(Date.now() - start).toBeLessThan(500);
  });

  test("a signal keeps nothing of the requests it was given to", async () => {
    const random = spyOn(Math, "random").mockReturnValue(0.02);
    try {
      const { signal } = new AbortController();
      const added = spyOn(signal, "addEventListener");
      const removed = spyOn(signal, "removeEventListener");
      const { fetch, calls } = twitch(() => (calls.tokens > 3 ? 200 : 503));
      const igdb = testClient(fetch);
      await igdb.raw("games", "limit 1;", { signal });
      expect(calls.tokens).toBe(4);
      expect(added.mock.calls.length).toBeGreaterThan(4);
      expect(removed.mock.calls).toHaveLength(added.mock.calls.length);
    } finally {
      random.mockRestore();
    }
  });

  test("the lock is given back when Twitch fails", async () => {
    let held = 0;
    const lock = async () => {
      held++;
      return async () => {
        held--;
      };
    };
    const tokenStore = { ...memoryTokenStore(), lock };
    const igdb = testClient(twitch(() => 503).fetch, { tokenStore, retryTimeoutMs: 1 });
    await expect(igdb.games.limit(1).execute()).rejects.toBeInstanceOf(NetworkError);
    expect(held).toBe(0);
  });

  test("the pause between two tries stops growing, so that Twitch is found again soon", async () => {
    const random = spyOn(Math, "random").mockReturnValue(0.01); // a hundredth of 500, 1,000, 2,000, 3,000...
    try {
      const pauses: number[] = [];
      const igdb = testClient(twitch(() => 503).fetch, {
        retryTimeoutMs: 250,
        hooks: { onRetry: ({ delayMs }) => pauses.push(delayMs) },
      });
      await expect(igdb.games.limit(1).execute()).rejects.toBeInstanceOf(NetworkError);
      expect(pauses.length).toBeGreaterThan(5);
      expect(pauses[0]).toBeLessThanOrEqual(5);
      expect(Math.max(...pauses)).toBeGreaterThan(20);
      expect(Math.max(...pauses)).toBeLessThanOrEqual(30);
    } finally {
      random.mockRestore();
    }
  });

  test("the pause starts short again once Twitch has answered", async () => {
    const random = spyOn(Math, "random").mockReturnValue(0.02); // pauses of 10 ms, then 20 and 40
    try {
      const answers = [503, 503, 200, 503, 200];
      const pauses: number[] = [];
      const fetch = (async (input: string | URL | Request) => {
        // The first token works once.
        if (!String(input).startsWith("https://id.twitch.tv"))
          return answers.length === 2
            ? Response.json({ message: "Authorization Failure" }, { status: 401 })
            : Response.json([{ id: 1 }]);
        return answers.shift() === 200
          ? Response.json({ access_token: `t${answers.length}`, expires_in: 5_000_000 })
          : new Response("", { status: 503 });
      }) as typeof globalThis.fetch;
      const hooks = { onRetry: ({ delayMs }: { delayMs: number }) => pauses.push(delayMs) };
      await testClient(fetch, { hooks }).games.limit(1);
      expect(pauses).toHaveLength(3);
      expect(pauses[1]).toBeGreaterThan(10);
      expect(pauses[2]).toBeLessThanOrEqual(10);
    } finally {
      random.mockRestore();
    }
  });

  test("a refused key makes no request wait: each hears it at once", async () => {
    const random = spyOn(Math, "random").mockReturnValue(0.99);
    try {
      const { fetch, calls } = twitch(() => 403);
      const igdb = testClient(fetch);
      const start = Date.now();
      for (let i = 1; i <= 3; i++)
        await expect(igdb.games.limit(i).execute()).rejects.toBeInstanceOf(AuthError);
      expect(Date.now() - start).toBeLessThan(400);
      expect(calls.tokens).toBe(3);
    } finally {
      random.mockRestore();
    }
  });

  test("a process that holds the lock of the token is waited for no longer than Twitch", async () => {
    const { fetch, calls } = twitch(() => 200);
    let asked = 0;
    const tokenStore = { ...memoryTokenStore(), lock: async () => void asked++ };
    const start = Date.now();
    await testClient(fetch, { tokenStore: tokenStore as never, attemptTimeoutMs: 500 }).games.limit(1);
    expect(Date.now() - start).toBeLessThan(1_500);
    expect(asked).toBeGreaterThan(1);
    expect(calls.tokens).toBe(1);
  });

  test("the token of the process that holds the lock is taken as soon as it is stored", async () => {
    const { fetch, calls } = twitch(() => 200);
    const memory = memoryTokenStore();
    // The other process still holds the lock.
    const tokenStore = { ...memory, lock: async () => null };
    setTimeout(() => memory.set({ token: "theirs", expiresAt: Date.now() + 5_000_000 }), 100);
    const start = Date.now();
    await testClient(fetch, { tokenStore: tokenStore as never, attemptTimeoutMs: 2_000 }).games.limit(1);
    expect(Date.now() - start).toBeLessThan(1_000);
    expect(calls.tokens).toBe(0);
  });

  test("a renewal ahead of expiry that fails waits 1 min, then 2, and is reported to hooks.onRetry", async () => {
    const start = Date.now();
    try {
      let status = 400;
      const { fetch, calls } = twitch(() => status);
      const store = memoryTokenStore();
      await store.set({ token: "stored", expiresAt: start + 86_400_000 }); // a day left
      const retries: unknown[] = [];
      const refreshed: number[] = [];
      const igdb = testClient(fetch, {
        tokenStore: store,
        hooks: {
          onRetry: (info) => retries.push(info),
          onTokenRefresh: (info) => refreshed.push(info.expiresAt),
        },
      });
      for (let id = 1; id <= 20; id++) expect(await igdb.games.where(`id = ${id}`)).toEqual([{ id: 1 }]);
      expect(calls.tokens).toBe(1);
      expect(retries).toEqual([
        { path: "oauth2/token", attempt: 1, delayMs: 60_000, reason: expect.any(AuthError) },
      ]);

      setSystemTime(start + 61_000);
      for (let id = 21; id <= 30; id++) await igdb.games.where(`id = ${id}`);
      expect(calls.tokens).toBe(2);
      expect(retries[1]).toMatchObject({ attempt: 2, delayMs: 120_000 });

      // Once the token expired, every request asks for one.
      setSystemTime(start + 86_400_000);
      await expect(igdb.games.where("id = 31").execute()).rejects.toBeInstanceOf(AuthError);
      await expect(igdb.games.where("id = 32").execute()).rejects.toBeInstanceOf(AuthError);
      expect(calls.tokens).toBe(4);

      status = 200;
      await igdb.games.where("id = 33");
      expect(calls.tokens).toBe(5);
      expect(refreshed).toEqual([start + 86_400_000 + 5_000_000_000]); // Twitch counts in seconds
      expect(retries).toHaveLength(2);
    } finally {
      setSystemTime();
    }
  });

  test("hooks.onAuthError reports refused credentials once per refusal, and until when the token works", async () => {
    const start = Date.now();
    try {
      const { fetch } = twitch(() => 400);
      const store = memoryTokenStore();
      await store.set({ token: "stored", expiresAt: start + 86_400_000 }); // a day left: renewed ahead
      const seen: { path: string; expiresAt: number | null; error: unknown }[] = [];
      const igdb = testClient(fetch, {
        tokenStore: store,
        hooks: {
          onAuthError: (info) => {
            seen.push(info);
            throw new Error("ignored");
          },
        },
      });
      for (const id of [1, 2, 3]) await igdb.games.where(`id = ${id}`);
      await Bun.sleep(0);
      expect(seen).toEqual([
        { path: "oauth2/token", expiresAt: start + 86_400_000, error: expect.any(AuthError) },
      ]);

      // Expired: five requests wait for one token request, which Twitch refuses.
      setSystemTime(start + 86_400_000);
      const results = await Promise.allSettled(
        [4, 5, 6, 7, 8].map((id) => igdb.games.where(`id = ${id}`).execute({ batch: false })),
      );
      expect(results.every((r) => r.status === "rejected" && r.reason instanceof AuthError)).toBe(true);
      expect(seen.slice(1)).toEqual([
        { path: "oauth2/token", expiresAt: null, error: expect.any(AuthError) },
      ]);
    } finally {
      setSystemTime();
    }
  });

  test("hooks.onAuthError: a 401 that joins a renewal ahead of expiry makes its refusal one that fails now", async () => {
    const store = memoryTokenStore();
    await store.set({ token: "stored", expiresAt: Date.now() + 86_400_000 });
    const fetch = (async (input: string | URL | Request) => {
      if (!String(input).startsWith("https://id.twitch.tv"))
        return Response.json({ message: "Authorization Failure" }, { status: 401 });
      await Bun.sleep(20);
      return Response.json({ status: 400, message: "invalid client secret" }, { status: 400 });
    }) as unknown as typeof globalThis.fetch;
    const seen: { path: string; expiresAt: number | null }[] = [];
    const igdb = testClient(fetch, {
      tokenStore: store,
      hooks: {
        onAuthError: async ({ path, expiresAt }) => {
          seen.push({ path, expiresAt });
          throw new Error("rejected, and ignored");
        },
      },
    });
    await expect(igdb.games.where("id = 1").execute()).rejects.toBeInstanceOf(AuthError);
    expect(seen).toEqual([{ path: "oauth2/token", expiresAt: null }]);
  });

  test("hooks.onAuthError reports a fixed accessToken IGDB refuses, per request", async () => {
    const fetch = (async () =>
      Response.json(
        { message: "Authorization Failure" },
        { status: 401 },
      )) as unknown as typeof globalThis.fetch;
    const seen: string[] = [];
    const igdb = testClient(fetch, {
      accessToken: "fixed",
      clientSecret: undefined,
      hooks: { onAuthError: (i) => seen.push(i.path) },
    });
    await expect(igdb.games.where("id = 1").execute()).rejects.toBeInstanceOf(AuthError);
    expect(seen).toEqual(["games"]);
  });

  test("a token request that fails is retried like IGDB, then rejects each query with its endpoint and query", async () => {
    const random = spyOn(Math, "random").mockReturnValue(0.01); // pauses of 5 ms, then 10, 20 and 30
    try {
      for (const [answer, type, retried] of [
        [() => Promise.reject(new TypeError("fetch failed")), NetworkError, true],
        [() => Response.json({ message: "unavailable" }, { status: 503 }), NetworkError, true],
        [() => Response.json({ message: "invalid client secret" }, { status: 400 }), AuthError, false],
      ] as const) {
        let tokens = 0;
        const fetch = (async (input: string | URL | Request) => {
          if (!String(input).startsWith("https://id.twitch.tv")) return Response.json([{ id: 1 }]);
          tokens++;
          return answer();
        }) as typeof globalThis.fetch;
        const igdb = testClient(fetch, { autoBatch: false, retryTimeoutMs: 300 });
        const [games, platforms] = await Promise.all([
          igdb.games.limit(1).catch((e) => e),
          igdb.platforms.limit(1).catch((e) => e),
        ]);
        if (retried) expect(tokens).toBeGreaterThan(4);
        else expect(tokens).toBe(1);
        expect(games).toBeInstanceOf(type);
        expect(games).toMatchObject({ endpoint: "games", query: "limit 1;" });
        expect(platforms).toMatchObject({ endpoint: "platforms", query: "limit 1;" });
      }
    } finally {
      random.mockRestore();
    }
  });

  test("a token renewal after a 401 that fails is retried like the first token", async () => {
    const random = spyOn(Math, "random").mockReturnValue(0); // no wait between tries
    try {
      // IGDB refuses the first token; Twitch then fails 6 tries before it hands out another.
      const statuses = [200, 503, 503, 503, 503, 503, 503];
      let tokens = 0;
      const sent: string[] = [];
      const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
        if (String(input).startsWith("https://id.twitch.tv")) {
          tokens++;
          const status = statuses.shift() ?? 200;
          return status === 200
            ? Response.json({ access_token: `token-${tokens}`, expires_in: 5_184_000 })
            : Response.json({ message: "unavailable" }, { status });
        }
        const authorization = new Headers(init?.headers).get("authorization") ?? "";
        sent.push(authorization);
        return authorization === "Bearer token-1"
          ? Response.json({ message: "Authorization Failure" }, { status: 401 })
          : Response.json([{ id: 1 }]);
      }) as typeof globalThis.fetch;
      expect(await testClient(fetch).games.limit(1)).toEqual([{ id: 1 }]);
      expect(tokens).toBe(8);
      expect(sent).toEqual(["Bearer token-1", "Bearer token-8"]);
    } finally {
      random.mockRestore();
    }
  });

  test("an error thrown by hooks.onTokenRefresh does not fail the request", async () => {
    const { fetch, calls } = twitch(() => 200);
    const retries: unknown[] = [];
    const igdb = testClient(fetch, {
      hooks: {
        onRetry: (info) => retries.push(info),
        onTokenRefresh: () => {
          throw new Error("a broken logger");
        },
      },
    });
    expect(await igdb.games.limit(1)).toEqual([{ id: 1 }]);
    expect(calls.tokens).toBe(1);
    expect(retries).toEqual([]);
  });
});
