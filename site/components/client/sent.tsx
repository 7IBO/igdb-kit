"use client";
// The raw view of a Try it that took more than one request: what a
// developer without igdb-kit would send, one request after the other, each
// with its Apicalypse body and IGDB's answer. How each one was answered
// (IGDB, the cache, a block of a multiquery) is said beside it.
import type { Exchange } from "@/lib/exchanges";
import { highlight } from "@/lib/query";
import { count, plural } from "@/lib/summary";
import { Chevron } from "./icons";
import { type JsonTools, JsonView } from "./json";

export function SentList({
  sent,
  endpoint,
  open,
  onOpen,
  bodies = true,
  lead = true,
  json,
}: {
  sent: Exchange[];
  endpoint: string;
  /** The request whose answer is shown, or null. */
  open: number | null;
  onOpen: (i: number | null) => void;
  /** False where the code panel above already shows each body. */
  bodies?: boolean;
  /** False under a bar that already counts the requests. */
  lead?: boolean;
  /** The find box and the folds of the bar, for the answer shown. */
  json?: JsonTools;
}) {
  const grouped = sent.some((e) => e.grouped);
  return (
    <div className="sent">
      {lead && (
        <p className="sent-lead">
          {sent.length === 1 ? (
            <>Without igdb-kit, this is the request to write and send by hand, and IGDB's answer to it.</>
          ) : (
            <>
              Without igdb-kit, these are <b>{sent.length} queries</b> to write and join by hand.
            </>
          )}
          {grouped && " igdb-kit grouped some into multiqueries, which count as one request each."}
        </p>
      )}
      <ol>
        {sent.map((e, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: two requests can be the same, and their order never moves
          <li key={`${e.path}:${e.body}:${i}`} className={open === i ? "open" : undefined}>
            <button
              type="button"
              className="sent-head"
              aria-expanded={open === i}
              onClick={() => onOpen(open === i ? null : i)}
            >
              <span className="n">{i + 1}</span>
              <span className="mono">POST /{e.path}</span>
              <span className="note">
                {e.status >= 400
                  ? `${e.status}`
                  : e.path.endsWith("/count")
                    ? "count"
                    : plural(e.rows, "row")}
                {e.total !== null && e.path !== `${endpoint}/count` ? `, x-count ${count(e.total)}` : ""}
                {e.cached ? ", from cache" : e.grouped ? ", in the multiquery" : `, ${e.ms} ms`}
              </span>
              <span className="push" />
              <Chevron open={open === i} />
            </button>
            {open === i && (
              <div className="sent-body">
                {bodies && (
                  <pre className="code">
                    <code
                      // biome-ignore lint/security/noDangerouslySetInnerHtml: escaped by highlight()
                      dangerouslySetInnerHTML={{
                        __html: e.body
                          ? highlight(e.body.replace(/; /g, ";\n"))
                          : "(no body: every row counts)",
                      }}
                    />
                  </pre>
                )}
                <JsonView data={e.data} endpoint={e.path.replace(/\/count$/, "")} {...json} />
                {Array.isArray(e.data) && e.rows > e.data.length && (
                  <p className="note">
                    The first {e.data.length} of {count(e.rows)} rows.
                  </p>
                )}
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
