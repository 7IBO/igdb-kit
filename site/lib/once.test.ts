import { afterEach, expect, test } from "bun:test";
import { once } from "./once";

const real = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = real;
});
const answers = (list: (() => Response)[]) => {
  let n = 0;
  globalThis.fetch = (async () => {
    const next = list[n++];
    if (!next) throw new Error("asked once too many");
    return next();
  }) as unknown as typeof fetch;
  return () => n;
};

test("a file that could not be read is asked for again, then kept", async () => {
  const asked = answers([
    () => {
      throw new TypeError("offline");
    },
    () => new Response("", { status: 503 }),
    () => Response.json({ a: 1 }),
  ]);
  const read = once("x.json", (raw: { a: number }) => raw.a + 1);
  expect(await read()).toBeNull();
  expect(await read()).toBeNull();
  // Two readers at once share one request.
  expect(await Promise.all([read(), read()])).toEqual([2, 2]);
  expect(await read()).toBe(2);
  expect(asked()).toBe(3);
});
