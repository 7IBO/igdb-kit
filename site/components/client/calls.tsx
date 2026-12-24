// The requests of a run in the bubble of an answer's foot: how long each
// took, its size, and whether IGDB or the cache answered it.
import type { Trace } from "@/lib/answer";

/** One line of the sheet a request, the total under them when there are several. */
export function callRows(trace: Trace[]): [string, React.ReactNode][] {
  const all = trace.reduce((n, t) => n + t.ms, 0);
  return [
    ...trace.map((t, i): [string, React.ReactNode] => [
      i ? "" : trace.length > 1 ? "Requests" : "Request",
      <>
        <span className="mono">{t.name}</span>
        <small>
          {[t.cached ? "kept 5 min in the cache" : `${t.ms} ms`, t.size, t.detail]
            .filter(Boolean)
            .join(" · ")}
        </small>
      </>,
    ]),
    ...(trace.length > 1 && all ? [["In all", `${all} ms`] as [string, React.ReactNode]] : []),
  ];
}
