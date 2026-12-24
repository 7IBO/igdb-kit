// The visitor's own Twitch key, kept in this tab only (sessionStorage) and
// sent to the docs server to be checked, then with each Try it and each name
// looked up. The server holds it in memory to reuse its token, never on disk
// or in a log (lib/kit-client.ts).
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
  sessionStorage.removeItem(`${KEY}-refused`);
  window.dispatchEvent(new Event("igdb-kit-docs-key"));
}
/** Twitch refused the saved key on a run: the key menu says so in red. */
export function markRefused() {
  sessionStorage.setItem(`${KEY}-refused`, "1");
  window.dispatchEvent(new Event("igdb-kit-docs-key"));
}
export const isRefused = () =>
  typeof window !== "undefined" && sessionStorage.getItem(`${KEY}-refused`) === "1";
/** Opens the key menu, from a run that the key stopped. */
export const openKeyMenu = () => window.dispatchEvent(new Event("igdb-kit-docs-key-open"));
