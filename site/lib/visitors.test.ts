// Who may ask the docs server for a run, and how many times: the docs key is
// shared by every visitor.
import { beforeEach, expect, test } from "bun:test";
import { fromElsewhere, MOST, remembers, visitorOf, waitOf } from "./visitors";

const from = (ip: string, more: Record<string, string> = {}) =>
  new Request("https://docs.test/api/query", { method: "POST", headers: { "x-forwarded-for": ip, ...more } });
/** A visitor no other test has. */
let n = 0;
let who = "";
beforeEach(() => {
  who = `visitor ${n++}`;
});

test("a visitor past the most waits until their first run is ten minutes old", () => {
  const start = Date.now();
  for (let i = 0; i < MOST.runs; i++) expect(waitOf(who, "runs", start + i * 1000)).toBe(0);
  expect(waitOf(who, "runs", start + 60_000)).toBe(540);
  // Another count, and another visitor, are apart.
  expect(waitOf(who, "names", start + 60_000)).toBe(0);
  expect(waitOf(`${who}, next door`, "runs", start + 60_000)).toBe(0);
  expect(waitOf(who, "runs", start + 600_000)).toBe(0);
  // Refused runs are not counted: the second one left the window a second later.
  expect(waitOf(who, "runs", start + 600_000)).toBe(1);
});

test("nothing is held of a visitor ten minutes after, once anybody runs a query", () => {
  // Past what the other tests counted.
  const start = Date.now() + 3_600_000;
  for (const use of ["runs", "names", "own"] as const) waitOf(who, use, start);
  waitOf("somebody else", "names", start + 599_000);
  expect(remembers(who)).toBe(true);
  waitOf("somebody else", "names", start + 600_000);
  expect(remembers(who)).toBe(false);
});

test("a visitor is told from another by a hash, never by the address", () => {
  const id = visitorOf(from("203.0.113.7"));
  expect(id).not.toContain("203");
  expect(visitorOf(from("203.0.113.7, 10.0.0.1"))).toBe(id);
  expect(visitorOf(from("::ffff:203.0.113.7"))).toBe(id);
  expect(visitorOf(from("203.0.113.8"))).not.toBe(id);
});

test("the addresses of one IPv6 network are one visitor", () => {
  const id = visitorOf(from("2001:db8:1:2:aaaa:bbbb:cccc:dddd"));
  expect(visitorOf(from("2001:db8:1:2::1"))).toBe(id);
  expect(visitorOf(from("2001:db8:1:3::1"))).not.toBe(id);
  expect(visitorOf(from("2001:db8::1"))).toBe(visitorOf(from("2001:db8:0:0:5::")));
});

test("another website cannot run a query through its visitors", () => {
  for (const site of ["cross-site", "same-site", "none"])
    expect(fromElsewhere(from("203.0.113.7", { "sec-fetch-site": site }))).toBe(true);
  expect(fromElsewhere(from("203.0.113.7", { "sec-fetch-site": "same-origin" }))).toBe(false);
  // An old browser does not say where it asks from.
  expect(fromElsewhere(from("203.0.113.7"))).toBe(false);
});
