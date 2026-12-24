// The headers every address answers with: what a page may load, and that no
// other site can show it in a frame.
import { expect, test } from "bun:test";
import config from "../next.config";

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
