"use client";
// The raw view of a Try it that took more than one request: what a
// developer without igdb-kit would send, one request after the other, each
// with its Apicalypse body and IGDB's answer. The call that made each one
// (a lookup, a page, a block of a multiquery) is said beside it.
import { useState } from "react";
import type { Exchange } from "@/lib/exchanges";
import { highlight } from "@/lib/query";
import { Chevron } from "./icons";
import { JsonView } from "./json";

export function SentList({
  sent,
  endpoint,
  bodies = true,
  lead = true,
}: {
  sent: Exchange[];
  endpoint: string;
  /** False where the code panel above already shows each body. */
  bodies?: boolean;
  /** False under a bar that already counts the requests. */
  lead?: boolean;
}) {
  const [open, setOpen] = useState<number | null>(sent.length - 1);
  const fetched = sent.filter((e) => !e.cached).length;
  const grouped = sent.some((e) => e.grouped);
  return (
    <div className="sent">
      {lead && (
        <p className="sent-lead">
          {sent.length === 1 ? (
            <>Without igdb-kit, this is the request to write and send by hand, and IGDB's answer to it.</>
          ) : (
            <>
              Without igdb-kit, this is <b>{sent.length} requests</b> to write, send and join by hand.
            </>
          )}
          {grouped && " igdb-kit grouped some into one multiquery."}
          {fetched < sent.length &&
            ` ${sent.length - fetched} came from igdb-kit's cache this time, without a call to IGDB.`}
        </p>
      )}
      <ol>
        {sent.map((e, i) => (
          <li key={`${e.path}:${e.body}:${i}`} className={open === i ? "open" : undefined}>
            <button
              type="button"
              className="sent-head"
              aria-expanded={open === i}
              onClick={() => setOpen(open === i ? null : i)}
            >
              <span className="n">{i + 1}</span>
              <span className="mono">POST /{e.path}</span>
              <span className="note">
                {e.status >= 400
                  ? `${e.status}`
                  : e.path.endsWith("/count")
                    ? "count"
                    : `${e.rows} ${e.rows === 1 ? "row" : "rows"}`}
                {e.total !== null && e.path !== `${endpoint}/count`
                  ? `, x-count ${e.total.toLocaleString("en-US")}`
                  : ""}
                {e.cached ? ", from cache" : e.grouped ? ", in the multiquery" : `, ${e.ms} ms`}
              </span>
              <span className="push" />
              <Chevron open={open === i} />
            </button>
            {open === i && (
              <div className="sent-body">
                {bodies && (
                  <pre className="code">
                    {/* biome-ignore lint/security/noDangerouslySetInnerHtml: escaped by highlight() */}
                    <code
                      dangerouslySetInnerHTML={{
                        __html: e.body
                          ? highlight(e.body.replace(/; /g, ";\n"))
                          : "(no body: every row counts)",
                      }}
                    />
                  </pre>
                )}
                <JsonView data={e.data} find="" collapse={0} endpoint={e.path.replace(/\/count$/, "")} />
                {e.rows > 50 && <p className="note">The first 50 of {e.rows} rows.</p>}
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
