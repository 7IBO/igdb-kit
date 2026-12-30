// The errors of the docs' server, sent to the console where their author reads them. The privacy page
// says what leaves: the kind of error, its message reduced to known technical words, the docs' files
// involved, the kind of request, the time. Never what a visitor typed, an address or a key.
import { IGDBError } from "../../packages/igdb-kit/src/index.ts";

const CONSOLE = "https://console.7ibo.dev";
const PATH = { error: "errors", ping: "ping" };
/** For the token and the send together. */
export const PATIENCE_MS = 2_500;
const MINUTE = 60_000;
/** The most errors sent in a minute. Next.js loads this file twice, for its hook and for the routes: each counts apart. */
export const MOST = 10;

/** Where an error comes from: the pattern of an address, `/api/run/[demo]`, never the one asked. */
export type Where = { route: string; method: string };

/** The words of the messages that V8, Node.js, Next.js and these docs write. */
const WORDS = new Set(
  `a aborted access action add after all allocation already an and any are argument array arraybuffer as
    assign assignment async at available bad be because been before between bigint body buffer but by call
    called cannot character chunk circular class client closed closes code column connect constant
    constructor control controller convert converting could count create date defined delete denied
    destructure device digits directory disturbed do docs double-quoted due eacces eai_again econnrefused
    econnreset eisdir either element emfile empty end endpoint enoent enospc enotfound eperm epipe error
    escaped etimedout exceeded expected expression extends extensible factory failed fetch file files find
    first for from function getaddrinfo group handler has header headers how igdb-kit illegal imported in
    incompatible index initial initialization input instance instantiated intermediate invalid invariant
    invoked is it iterable iterator its json key know language left length line literal load loaded locked
    malformed many maximum may memory method missing mix module must name new no non-whitespace not null
    number object of on once only open operation operator option or order other out outside own package
    parse permission position primitive promise promises properties property prototype proxy purpose range
    read readablestream reading received receiver redefine reduce refuses regular rejected request required
    reset response return returned route scope second sent serialize server set setting should side size
    socket space specified stack starting state stream string structure such supported symbol syntax tag
    target terminated test the they this time timed timeout to token too twitch type types undefined
    unexpected unknown unsupported unterminated unusable url use used valid value variable was were with
    without write`.split(/\s+/),
);

/** A message without the words that no engine writes: any of those could be a visitor's. */
export const inKnownWords = (message: string) =>
  message
    .replace(/[^\s.,:;()]+/g, (word) => (WORDS.has(word.toLowerCase()) ? word : "…"))
    .replace(/…(?:[\s.,:;()]*…)+/g, "…");

const FRAME =
  /^\s+at (?:async )?(?:[\w$.<>#[\] -]+ \()?(?:<anonymous>|(?:node:|file:\/\/|\/)[^\s"']+:\d+:\d+)\)?$/;

/** The lines of a stack that name a file. Those before them repeat the message. */
function framesOf({ stack = "", message }: Error) {
  const lines = stack.slice(stack.indexOf(message) + message.length).split("\n");
  return lines.filter((line) => FRAME.test(line)).slice(0, 30);
}

/** What leaves of an error. */
export function reportOf(thrown: unknown, { route, method }: Where) {
  const e = thrown instanceof Error ? thrown : new Error(String(thrown));
  return {
    source: "server",
    name: /^\w{1,100}$/.test(e.name) ? e.name : "Error",
    // Cut first: a word cut short is one more that is not known.
    message: inKnownWords(e.message.slice(0, 1_000)),
    stack: framesOf(e).join("\n").slice(0, 8_000),
    route,
    method,
    version: process.env.VERCEL_GIT_COMMIT_SHA,
    environment: "production",
    at: new Date().toISOString(),
  };
}

/** One try, which never throws: with the console down, the docs answer as if it were up. */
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
    if (!ok) console.error(`The console refused the ${what}: ${status}`);
  } catch (e) {
    console.error(`The console did not get the ${what}: ${(e as Error).message}`);
  }
}

const online = () => process.env.VERCEL_ENV === "production";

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
 * Sends an error to the console, from the docs online only. It resolves once
 * the send has started: the host keeps the function up until its end, and no
 * visitor waits for it.
 */
export async function sendError(thrown: unknown, where: Where) {
  if (!online()) return;
  const said = reportOf(thrown, where);
  if (!leaves(`${said.route} ${said.name} ${said.message}`, Date.now())) return;
  const { waitUntil } = await import("@vercel/functions");
  waitUntil(post("error", said));
}

/** A failure that is an answer: IGDB's, Twitch's, the query's, or that of a run past its time. */
export const isAnswer = (e: unknown) =>
  e instanceof IGDBError || /^(?:Abort|Timeout)Error$/.test((e as Error | undefined)?.name ?? "");

/** The same for an error caught here, once in the host's log, where Next.js writes only the others. */
export async function report(caught: unknown, where: Where) {
  const { name, message, stack } = reportOf(caught, where);
  console.error(`${where.method} ${where.route}: ${name}: ${message}\n${stack}`);
  await sendError(caught, where);
}

class TestError extends Error {
  override name = "TestError";
}

/** What runs on its own, under the name of its schedule in vercel.json. */
export const JOBS: Record<string, () => Promise<void>> = {
  // A day without it, and the console says that an error would not reach it.
  "console-ping": async () => {
    if (online()) await post("ping");
  },
  // Thrown to Next.js, for the way of any error that nothing caught.
  "console-test": async () => {
    throw new TestError("A test error, sent on purpose.");
  },
};
