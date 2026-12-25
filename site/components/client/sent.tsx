"use client";
import { readable } from "@/lib/code";
// The raw view of a Try it that took more than one request: what a
// developer without igdb-kit would send, one request after the other, each
// with its Apicalypse body and IGDB's answer. How each one was answered
// (IGDB, the cache, a block of a multiquery) is said beside it.
import type { Exchange } from "@/lib/exchanges";
import { hanging } from "@/lib/hanging";
import { answered, count } from "@/lib/summary";
import { Breaks, Facts } from "../breaks";
import { Chevron } from "./icons";
import { type JsonTools, JsonView } from "./json";

/** IGDB's answer to one request, and how much of it the page leaves out. */
export function SentAnswer({ of: e, json }: { of: Exchange; json?: JsonTools }) {
  return (
    <>
      <JsonView
        data={e.data}
        endpoint={e.status < 400 ? e.path.replace(/\/count$/, "") : undefined}
        {...json}
      />
      {Array.isArray(e.data) && e.rows > e.data.length && (
        <p className="note">
          The first {e.data.length} of {count(e.rows)} rows.
        </p>
      )}
    </>
  );
}

export function SentList({
  sent,
  open,
  onOpen,
  bodies = true,
  json,
}: {
  sent: Exchange[];
  /** The request whose answer is shown, or null. */
  open: number | null;
  onOpen: (i: number | null) => void;
  /** False where the code panel above already shows each body. */
  bodies?: boolean;
  /** The find box and the folds of the bar, for the answer shown. */
  json?: JsonTools;
}) {
  return (
    <div className="sent">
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
              {sent.length > 1 && <span className="n">{i + 1}</span>}
              <span className="what">
                <span className="mono">
                  POST <Breaks>{`/${e.path}`}</Breaks>
                </span>
                <span className="note">
                  <Facts of={answered(e)} />
                </span>
              </span>
              <Chevron open={open === i} />
            </button>
            {open === i && (
              <div className="sent-body">
                {bodies && (
                  <pre className="code">
                    <code
                      // biome-ignore lint/security/noDangerouslySetInnerHtml: escaped by hanging()
                      dangerouslySetInnerHTML={{
                        __html: e.body
                          ? hanging(readable(e.body), "apicalypse")
                          : "(no body: every row counts)",
                      }}
                    />
                  </pre>
                )}
                <SentAnswer of={e} json={json} />
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
