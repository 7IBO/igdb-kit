// Who asks the docs server for a run, and how many runs they had.
import { createHmac, randomBytes } from "node:crypto";

/** The runs of a visitor are counted over ten minutes. */
const WINDOW = 10 * 60_000;

/**
 * The most in that time. An example can take several requests, and the docs
 * key is shared. The names of an answer's ids and the ones proposed while
 * typing have their own count, one small request each: they never use up the
 * runs. A visitor's own key is theirs to spend, but not this server's time.
 */
export const MOST = { runs: 40, names: 120, own: 300 };
export type Use = keyof typeof MOST;

/** Visitors remembered at once. */
const KEPT = 1000;
const seenBy: Record<Use, Map<string, number[]>> = { runs: new Map(), names: new Map(), own: new Map() };

/** The part of an address that names a home or an office: an IPv6 one changes its second half at will. */
function network(ip: string) {
  if (ip.includes(".")) return ip.slice(ip.lastIndexOf(":") + 1);
  const [left = "", right] = ip.split("::");
  const groups = left.split(":");
  while (right !== undefined && groups.length < 4) groups.push("0");
  return groups.slice(0, 4).join(":");
}

/** A visitor's address is never kept: this process hashes it with a key that it forgets when it stops. */
const secret = randomBytes(32);
export function visitorOf(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  return createHmac("sha256", secret).update(network(ip)).digest("base64url").slice(0, 22);
}

/** Forgets who asked nothing for ten minutes, in every count: the privacy page promises it. */
function forget(now: number) {
  // In the order of their last run: the first ones may be past their ten minutes.
  for (const all of Object.values(seenBy))
    for (const [who, runs] of all) {
      if (now - (runs.at(-1) ?? 0) < WINDOW) break;
      all.delete(who);
    }
}
/** Whether something of a visitor is still held. */
export const remembers = (visitor: string) => Object.values(seenBy).some((all) => all.has(visitor));

/** Counts a run of a visitor: 0, or the seconds to wait when they had the most already. */
export function waitOf(visitor: string, use: Use, now = Date.now()) {
  forget(now);
  const all = seenBy[use];
  const runs = (all.get(visitor) ?? []).filter((t) => now - t < WINDOW);
  if (runs.length >= MOST[use]) return Math.ceil(((runs[0] ?? now) + WINDOW - now) / 1000);
  all.delete(visitor);
  all.set(visitor, [...runs, now]);
  if (all.size > KEPT) all.delete(all.keys().next().value as string);
  return 0;
}

/**
 * Whether another website asks, through a visitor's browser: it would spend
 * the docs key without a word. A browser too old to say it, and a program,
 * pass: they are counted like any visitor.
 */
export const fromElsewhere = (request: Request) =>
  (request.headers.get("sec-fetch-site") ?? "same-origin") !== "same-origin";
