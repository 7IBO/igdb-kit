// The errors of the docs' server, sent to the console where their author reads them. The privacy page
// says what leaves: the kind of error, its message reduced to known technical words, the docs' files
// involved, the kind of request, the time. Never an address, a key, nor a word that WORDS has not.
import {
  AuthError,
  IGDBError,
  NotFoundError,
  PayloadTooLargeError,
  QueryError,
  TierError,
} from "../../packages/igdb-kit/src/index.ts";
import { SITE } from "./site";

const CONSOLE = "https://console.7ibo.dev";
const PATH = { error: "errors", ping: "ping" };
/** For the token and the send together. */
export const PATIENCE_MS = 2_500;
const MINUTE = 60_000;
/** The most sent in a minute. Next.js loads this file twice, for its hook and its routes: each counts. */
export const MOST = 10;

/**
 * Where an error comes from: the pattern of an address, `/api/run/[demo]`, never the one asked. `path` is
 * for the run of an example alone, whose name is one of these docs' own.
 */
export type Where = { route: string; method: string; path?: string };

/** The words of the messages that V8, Node.js, Next.js, Twitch, IGDB, igdb-kit and these docs write. */
const WORDS = new Set(
  `400 401 403 404 413 a aborted access action add after all allocation already an and any are
    argument array arraybuffer as assign assignment async at authentication available bad be because
    been before between bigint body buffer but by call called cannot character chunk circular class
    client closed closes code column connect constant constructor control controller convert
    converting could count create date defined delete denied destructure device digits directory
    disturbed do docs double-quoted due eacces eai_again econnrefused econnreset eisdir either
    element emfile empty end endpoint enoent enospc enotfound eperm epipe error escaped etimedout
    exceeded expected expecting expression extends extensible factory failed fetch field file files
    filter find first for forbidden from function getaddrinfo got group handler has header headers
    how igdb igdb-kit illegal imported in incompatible index initial initialization input instance
    instantiated intermediate invalid invariant invoked is it iterable iterator its json key know
    language left length like line literal load loaded locked look malformed many maximum may memory
    method missing mix module must name new no non-whitespace not null number object of on once only
    open operation operator option or order other out outside own package parse permission position
    primitive promise promises properties property prototype proxy purpose query quotes range read
    readablestream reading received receiver redefine reduce refused refuses regular rejected
    request required reset response return returned route scope second sent serialize server set
    setting should side size socket space specified stack starting state stream string structure
    such supported surround symbol syntax tag target terminated test that the they this tier time
    timed timeout to token too twitch type types undefined unexpected unknown unsupported
    unterminated unusable url use used valid value variable was were with without write`.split(/\s+/),
);

/** A message without the words that no engine writes: any of those could be a visitor's. */
export const inKnownWords = (message: string) =>
  message
    .replace(/[^\s.,:;()]+/g, (word) => (WORDS.has(word.toLowerCase()) ? word : "…"))
    .replace(/…(?:[\s.,:;()]*…)+/g, "…");

const FRAME =
  /^\s+at (?:async )?(?:[\w$.<>#[\] -]+ \()?(?:<anonymous>|(?:node:|file:\/\/|\/)[^\s"']+:\d+:\d+)\)?$/;

/**
 * The lines of a stack that name a file. Those before them repeat the message, whose own lines can look
 * the same: none is kept when the stack does not begin with the message as it is now, for nothing then
 * tells them apart.
 */
function framesOf({ stack = "", message }: Error) {
  const [name = ""] = stack.split(/[:\n]/, 1);
  const head = `${message ? `${name}: ${message}` : name}\n`;
  const lines = stack.startsWith(head) ? stack.slice(head.length).split("\n") : [];
  return lines.filter((line) => FRAME.test(line)).slice(0, 30);
}

/** What leaves of an error. */
export function reportOf(thrown: unknown, { route, method, path }: Where) {
  const e = thrown instanceof Error ? thrown : new Error(String(thrown));
  return {
    source: "server",
    name: /^\w{1,100}$/.test(e.name) ? e.name : "Error",
    // Cut first: a word cut short is one more that is not known.
    message: inKnownWords(e.message.slice(0, 1_000)),
    stack: framesOf(e).join("\n").slice(0, 8_000),
    route,
    path,
    method,
    version: process.env.VERCEL_GIT_COMMIT_SHA,
    environment: "production",
    at: new Date().toISOString(),
  };
}

/**
 * One try, which never throws: with the console down, the docs answer as if it were up. It says whether
 * the console took it.
 */
async function post(what: "error" | "ping", body?: object) {
  const signal = AbortSignal.timeout(PATIENCE_MS);
  try {
    // Loaded for an error or a ping alone: no page waits for it.
    const { getVercelOidcToken } = await import("@vercel/oidc");
    const token = await getVercelOidcToken({ audience: CONSOLE, signal });
    const { ok, status } = await fetch(`${CONSOLE}/api/ingest/${PATH[what]}`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: body && JSON.stringify(body),
      signal,
    });
    if (ok) return true;
    console.error(`The console refused the ${what}: ${status}`);
  } catch (e) {
    console.error(`The console did not get the ${what}: ${(e as Error).message}`);
  }
  return false;
}

/** Whether these docs are the ones online, not a preview of them nor a copy that someone else hosts. */
const online = () =>
  process.env.VERCEL_ENV === "production" && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` === SITE;

/** The errors sent in the last minute. */
const lately = new Map<string, number>();
/** Whether an error leaves: the same one once a minute, and MOST of them at most. */
function leaves(error: string, now: number) {
  for (const [sent, at] of lately) if (now - at >= MINUTE) lately.delete(sent);
  if (lately.has(error) || lately.size >= MOST) return false;
  lately.set(error, now);
  return true;
}

/**
 * Sends an error to the console, from the docs online only. One that was `caught` is written in the
 * host's log too, where Next.js writes only the others. It never throws, whatever was thrown, and
 * resolves once the send has started: the host keeps the function up until its end, and no visitor
 * waits for it.
 */
export async function sendError(thrown: unknown, where: Where, caught = false) {
  try {
    const said = reportOf(thrown, where);
    const place = said.path ?? said.route;
    if (caught) console.error(`${said.method} ${place}: ${said.name}: ${said.message}\n${said.stack}`);
    if (!online() || !leaves(`${place} ${said.name} ${said.message}`, Date.now())) return;
    const { waitUntil } = await import("@vercel/functions");
    waitUntil(post("error", said));
  } catch (e) {
    console.error(`The console did not get the error: ${(e as Error).message}`);
  }
}

/** A run that failed: whether the docs wrote its query, around a text `typed` by a visitor, on whose key. */
export type Failed = { ours: boolean; typed?: boolean; ownKey: boolean };

const REFUSALS = [QueryError, NotFoundError, PayloadTooLargeError, TierError];

/**
 * Whether the docs' author has something to repair: a bug, the docs key refused, a query of the docs that
 * IGDB refuses to every visitor. A visitor's own query or key refused is the answer they get, and so are
 * IGDB down and a run past its time.
 */
export function isOurs(e: unknown, { ours, typed, ownKey }: Failed) {
  if (/^(?:Abort|Timeout)Error$/.test((e as Error | undefined)?.name ?? "")) return false;
  if (!(e instanceof IGDBError)) return true;
  if (!(e instanceof AuthError)) return ours && REFUSALS.some((refusal) => e instanceof refusal);
  // The 403 of IGDB is about the query, unlike Twitch's: its firewall takes a typed "<svg>" for an attack.
  return !ownKey && (!e.message.startsWith("Forbidden on ") || (ours && !typed));
}

/** Tells the docs' author of a failure that a route caught, when it is theirs to repair. */
export async function report(caught: unknown, where: Where, failed: Failed) {
  if (isOurs(caught, failed)) await sendError(caught, where, true);
}

class TestError extends Error {
  override name = "TestError";
}

/** What runs on its own, under the name of its schedule in vercel.json. Each says whether it is done. */
export const JOBS: Record<string, () => Promise<boolean>> = {
  // A day without it, and the console says that an error would not reach it.
  "console-ping": async () => {
    if (online()) return post("ping");
    console.error(`No ping: these docs are not the ones at ${SITE}`);
    return false;
  },
  // Thrown to Next.js, for the way of any error that nothing caught.
  "console-test": async () => {
    throw new TestError("A test error, sent on purpose.");
  },
};
