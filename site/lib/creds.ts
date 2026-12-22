// The visitor's own Twitch key, kept in this tab only (sessionStorage) and
// sent to the docs relay with each Try it. Never stored on the server.
export type Creds = { id: string; secret: string } | null;
const KEY = "igdb-kit-docs-key";
export function readCreds(): Creds {
  if (typeof window === "undefined") return null;
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
}
export function writeCreds(c: Creds) {
  if (c) sessionStorage.setItem(KEY, JSON.stringify(c));
  else sessionStorage.removeItem(KEY);
  window.dispatchEvent(new Event("igdb-kit-docs-key"));
}
export const RELAY = process.env.NEXT_PUBLIC_RELAY === "1";
