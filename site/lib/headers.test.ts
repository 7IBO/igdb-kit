// The headers every address answers with: what a page may load, and that no
// other site can show it in a frame.
import { expect, test } from "bun:test";
import { POST } from "../app/api/query/route";
import config from "../next.config";
import { textHeaders } from "./site";

test("every page says what it may load, and refuses to be framed", async () => {
  const [every, ...others] = (await config.headers?.()) ?? [];
  expect(others).toEqual([]);
  expect(every?.source).toBe("/:path*");
  const said = Object.fromEntries((every?.headers ?? []).map((h) => [h.key, h.value]));
  expect(said).toMatchObject({ "X-Frame-Options": "DENY", "X-Content-Type-Options": "nosniff" });
  const csp = (said["Content-Security-Policy"] ?? "").split("; ");
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("script-src 'self' 'unsafe-inline'");
  // Covers and screenshots, the only thing the pages load from elsewhere.
  expect(csp.filter((x) => x.includes("https:"))).toEqual(["img-src 'self' data: https://images.igdb.com"]);
  expect(config.poweredByHeader).toBe(false);
});

test("a file made for tools is read from any page, a run from the docs alone", async () => {
  expect(textHeaders("application/json")).toMatchObject({ "Access-Control-Allow-Origin": "*" });
  const run = await POST(new Request("https://docs.test/api/query", { method: "POST" }));
  expect(run.headers.get("access-control-allow-origin")).toBeNull();
});
