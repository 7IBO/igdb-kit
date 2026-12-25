"use client";
// IGDB's answers where a Try it took more than one request, one after the
// other, in the order of the code over them, which has the text of each. How
// each one was answered (IGDB, the cache, a block of a multiquery) is said
// beside it.
import type { Exchange } from "@/lib/exchanges";
import { answered, count } from "@/lib/summary";
import { Breaks, Facts } from "../breaks";
import { Chevron } from "./icons";
import { inPlace } from "./in-place";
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
  json,
}: {
  sent: Exchange[];
  /** The request whose answer is shown, or null. */
  open: number | null;
  onOpen: (i: number | null) => void;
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
              onClick={({ currentTarget: head }) =>
                inPlace(head, () => onOpen(open === i ? null : i), {
                  row: head.closest("li"),
                  box: head.closest(".sent"),
                })
              }
            >
              <span className="n">{i + 1}</span>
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
                <SentAnswer of={e} json={json} />
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
