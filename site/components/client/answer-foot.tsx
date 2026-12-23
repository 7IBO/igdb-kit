"use client";
import { useMemo } from "react";
import { gapsOf, type Result, SHAPE } from "@/lib/answer";
import type { QueryState } from "@/lib/query";
import { count, plural } from "@/lib/summary";
import { Breaks, Facts, Sheet } from "../breaks";
import { callRows } from "./calls";
import { Chevron } from "./icons";
import { useQ } from "./store";
import type { Hov } from "./tip";

/**
 * Under the answer, as a table says its rows: over it, the bar had no room
 * left for them, and their text was cut at most widths. The same under both
 * views, the detail in a bubble, and the way to the next rows.
 */
export function AnswerFoot({
  res,
  at,
  raw,
  shown,
  said,
  stale,
  hov,
}: {
  res: Result;
  /** The query the answer came from. */
  at: QueryState;
  raw: boolean;
  /** The JSON on screen: igdb-kit's value, or IGDB's. */
  shown: unknown;
  /** The rows, then the requests, in words. */
  said: string[];
  stale: boolean;
  hov: Hov;
}) {
  const { set, run } = useQ();
  const gaps = useMemo(() => gapsOf(shown), [shown]);
  const { total } = res;
  const paged = !res.kitError && (at.returns === "list" || at.returns === "total") && res.count > 0;
  const lastPage = total !== null ? at.offset + res.count >= total : res.count < Math.max(1, at.limit);
  const page = (d: 1 | -1) => {
    set((q) => ({ ...q, offset: Math.max(0, at.offset + d * at.limit) }));
    run();
  };
  const details = (
    <Sheet
      of={[
        [
          "Returns",
          <>
            <span className="mono">{SHAPE[at.returns][raw ? 1 : 0]}</span>
            {total !== null && (at.returns === "list" || raw) && at.returns !== "count" && (
              <small>{raw ? `total in the x-count header` : "withCount() adds the total"}</small>
            )}
          </>,
        ],
        ...callRows(res.trace),
        paged && [
          "Page",
          `${count(Math.floor(at.offset / at.limit) + 1)}${total !== null ? ` of ${count(Math.ceil(total / at.limit))}` : ""}`,
        ],
        paged && [
          "Sort",
          at.sort ? (
            <>
              <span className="mono">{at.sort.field}</span>{" "}
              {at.sort.dir === "asc" ? "ascending" : "descending"}
            </>
          ) : (
            "IGDB's order"
          ),
        ],
        gaps && [
          "Empty",
          <>
            <span className="mono">
              <Breaks>{`${gaps.of.slice(0, 3).join(", ")}${gaps.of.length > 3 ? ", …" : ""}`}</Breaks>
            </span>
            <small>left out by IGDB on {plural(gaps.rows, "row")}</small>
          </>,
        ],
      ]}
    />
  );
  return (
    <div className="panel-foot resp-foot">
      <span className="note sum" {...hov(details)}>
        <Facts of={said} />
      </span>
      <span className="push" />
      {paged && !stale && (
        <span className="pager flex flex-none gap-1.5">
          <button
            type="button"
            className="icon-btn"
            aria-label="Previous page"
            disabled={at.offset === 0}
            {...hov(
              at.offset === 0
                ? "This is the first page"
                : `Rows ${count(Math.max(0, at.offset - at.limit) + 1)} and on`,
              false,
            )}
            onClick={() => page(-1)}
          >
            <Chevron back />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Next page"
            disabled={lastPage}
            {...hov(
              lastPage ? "This is the last page" : `Rows ${count(at.offset + at.limit + 1)} and on`,
              false,
            )}
            onClick={() => page(1)}
          >
            <Chevron />
          </button>
        </span>
      )}
    </div>
  );
}
