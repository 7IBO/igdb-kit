"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RELAY, readCreds } from "@/lib/creds";
import { BASE, type Result, rawOf, run } from "@/lib/engine";
import { apicalypse, curlCode, fetchCode, highlight, kitCode, noValue } from "@/lib/query";
import { runLive, type Shape } from "@/lib/relay";
import { Braces, Check, Chevron, Copy, Find, Fold, Lines, Play } from "./icons";
import { JsonView, TypeView } from "./json";
import { Seg } from "./seg";
import { useQ } from "./store";
import { useTip } from "./tip";

export function CodePanel() {
  const { s, field, constOf, run: go, errors, busy, tab, setTab } = useQ();
  const { hov, el } = useTip();
  const [copied, setCopied] = useState<"code" | "ai" | null>(null);
  const body = apicalypse(s, field);
  const empty = s.where.filter((c) => !noValue(c.op) && c.values.length === 0).length;
  const code =
    tab === "kit"
      ? kitCode(s, field, constOf)
      : tab === "apicalypse"
        ? body
        : tab === "curl"
          ? curlCode(s, body)
          : fetchCode(s, body);
  const blocked = Object.values(errors).find(Boolean);
  const copy = async (text: string, what: "code" | "ai") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 1500);
    } catch {}
  };
  return (
    <section className="panel" aria-label="Code">
      <div className="panel-head">
        <Seg
          label="Language"
          options={[
            ["kit", "igdb-kit"],
            ["apicalypse", "Apicalypse"],
            ["curl", "curl"],
            ["fetch", "fetch"],
          ]}
          value={tab}
          onChange={setTab}
        />
        <span className="push" />
        <button
          type="button"
          className="icon-btn"
          {...hov(copied === "ai" ? "Copied" : "Copy for AI: the query, its code and its body", false)}
          aria-label={copied === "ai" ? "Copied" : "Copy for AI"}
          onClick={() =>
            copy(
              `igdb-kit ${s.endpoint} query.\n\nTypeScript:\n${kitCode(s, field, constOf)}\n\nApicalypse body:\n${body}`,
              "ai",
            )
          }
        >
          {copied === "ai" ? <Check /> : <Lines />}
        </button>
        <button
          type="button"
          className="icon-btn"
          {...hov(copied === "code" ? "Copied" : "Copy the code", false)}
          aria-label={copied === "code" ? "Copied" : "Copy the code"}
          onClick={() => copy(code, "code")}
        >
          {copied === "code" ? <Check /> : <Copy />}
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={Boolean(blocked) || busy}
          aria-busy={busy}
          onClick={go}
        >
          <Play /> {busy ? "Running" : "Try it"}
        </button>
      </div>
      <pre className="code">
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: escaped by highlight() */}
        <code dangerouslySetInnerHTML={{ __html: highlight(code) }} />
      </pre>
      {/* Said only when there is something to say: the head holds the actions. */}
      {(blocked || empty > 0) && (
        <div className="panel-foot">
          {blocked ? (
            <span className="note err">{blocked}</span>
          ) : (
            <span className="note">
              {empty === 1 ? "A condition has" : `${empty} conditions have`} no value yet: left out of the
              code.
            </span>
          )}
        </div>
      )}
      {el}
    </section>
  );
}

const RAW_NOTE: Partial<Record<string, string>> = {
  list: "The same rows igdb-kit gives when the query is awaited; IGDB adds the total in its x-count header.",
  count: "IGDB sends { count }; igdb-kit's count() returns the number.",
  first: "IGDB sends a list of one; igdb-kit's first() returns the row, or null.",
  total:
    "IGDB sends the rows and the total in its x-count header; igdb-kit's withCount() returns { data, total, offset, limit, hasMore }.",
};

export function ResponsePanel() {
  const { s, set, first, ran, run: again, busy, setBusy, src, setSrc } = useQ();
  // What igdb-kit returns first; what IGDB's API sends on demand, or when a
  // code tab without igdb-kit is chosen.
  const shape: Shape = src;
  const shapeRef = useRef(shape);
  shapeRef.current = shape;
  const [liveShape, setLiveShape] = useState<Shape>("kit");
  const [res, setRes] = useState<Result | null>(first);
  // Until Try it runs, the panel shows the rows captured when the site was
  // built, labelled as an example: no status, no timing, nothing that reads
  // as a request the visitor did not make.
  const [live, setLive] = useState(false);
  // The query the answer on screen came from: once the query changes, the
  // panel says the answer is for the previous one.
  const [ranFor, setRanFor] = useState(() => JSON.stringify(s));
  const stale = JSON.stringify(s) !== ranFor;
  const ranReturns = (JSON.parse(ranFor) as typeof s).returns;
  // The example captured at build is igdb-kit's shape; the raw tabs show
  // what IGDB sends for it.
  const shown = !res ? null : !live && shape === "raw" ? rawOf(ranReturns, res.data) : res.data;
  const rowsOf = (d: unknown) =>
    Array.isArray(d)
      ? d
      : d && typeof d === "object" && Array.isArray((d as { data?: unknown }).data)
        ? (d as { data: unknown[] }).data
        : [];
  const [copiedRes, setCopiedRes] = useState(false);
  // IGDB leaves out a field a row has no value for, rather than sending
  // null: rows of one answer can differ, which reads as a bug unless said.
  const gaps = (() => {
    const rows = rowsOf(shown) as Record<string, unknown>[];
    if (rows.length < 2 || typeof rows[0] !== "object") return null;
    const keys = [...new Set(rows.flatMap((r) => Object.keys(r ?? {})))];
    const short = rows.filter((r) => keys.some((k) => !(k in (r ?? {}))));
    if (!short.length) return null;
    const missing = keys.filter((k) => short.some((r) => !(k in (r ?? {}))));
    return `${short.length} of ${rows.length} rows have no ${missing.slice(0, 3).join(", ")}${missing.length > 3 ? "…" : ""}: IGDB leaves out a field that has no value.`;
  })();
  const [failed, setFailed] = useState<string | null>(null);
  const hasRows = Boolean(res && res.count > 0);
  const [view, setView] = useState<"json" | "type">(first && first.count > 0 ? "json" : "type");
  const [find, setFind] = useState<string | null>(null);
  const [collapse, setCollapse] = useState(0);
  const sRef = useRef(s);
  sRef.current = s;
  const go = useCallback(
    (q: typeof s) => {
      const as = shapeRef.current;
      setBusy(true);
      setFailed(null);
      // The real relay answers in under a second; past ten seconds the
      // visitor gets an error and a way to try again rather than a spinner.
      const late = new Promise<never>((_, no) =>
        setTimeout(() => no(new Error("IGDB did not answer within 10 seconds.")), 10000),
      );
      const ask =
        RELAY || readCreds()
          ? runLive(q, as)
          : run(q).then((r) => (as === "raw" ? { ...r, data: rawOf(q.returns, r.data) } : r));
      Promise.race([ask, late])
        .then((r) => {
          setRes(r);
          setLive(true);
          setLiveShape(as);
          setView("json");
          setRanFor(JSON.stringify(q));
        })
        .catch((e: Error) => {
          setRes(null);
          setFailed(e.message || "The request failed.");
        })
        .finally(() => setBusy(false));
    },
    [setBusy],
  );
  useEffect(() => {
    if (ran) go(sRef.current);
  }, [ran, go]);
  // A change of tab after a run asks again in the other shape, for the
  // same query: the answer on screen always matches the code beside it.
  const ranRef = useRef(ranFor);
  ranRef.current = ranFor;
  useEffect(() => {
    if (live && liveShape !== shape) go(JSON.parse(ranRef.current));
  }, [shape, live, liveShape, go]);
  const text = useMemo(() => (shown === null ? "" : JSON.stringify(shown, null, 2)), [shown]);
  const { hov, el } = useTip();
  const counted = ranReturns === "count";
  const ms = res?.trace.reduce((n, t) => n + t.ms, 0) ?? 0;
  // Where the answer stands in the whole list: its rows, of how many, in
  // which order. The query it came from, not the builder's current one.
  const at = JSON.parse(ranFor) as typeof s;
  const listed = res && !counted && at.returns !== "first" && res.count > 0;
  const fmt = (n: number) => n.toLocaleString("en-US");
  // An awaited query and first() return rows without a total: only
  // withCount(), and IGDB's x-count header on the raw answer, give one.
  const knownTotal = at.returns === "total" || (live ? liveShape : shape) === "raw";
  const range = listed
    ? `${fmt(at.offset + 1)}–${fmt(at.offset + res.count)}${knownTotal ? ` of ${fmt(res.total)}` : ""}`
    : "";
  const lastPage = knownTotal
    ? at.offset + (res?.count ?? 0) >= (res?.total ?? 0)
    : (res?.count ?? 0) < at.limit;
  const METHOD: Record<string, string> = {
    list: "await",
    first: "first()",
    count: "count()",
    total: "withCount()",
  };
  const page = (d: 1 | -1) => {
    set((q) => ({ ...q, offset: Math.max(0, at.offset + d * at.limit) }));
    again();
  };
  const summary = res
    ? [
        // The raw answer's status is its dot; the call is in the bubble.
        // A count or a first row is one small value: its size says nothing.
        counted || at.returns === "first"
          ? ""
          : listed
            ? range
            : `${res.count} ${s.endpoint.replace(/_/g, " ")}`,
        listed || counted || at.returns === "first" ? "" : `${(res.bytes / 1024).toFixed(1)} kB`,
        live && !listed ? `${ms} ms` : "",
        live && !listed && res.trace.some((t) => t.detail?.startsWith("Served from the docs cache"))
          ? "from cache"
          : "",
        gaps ? "some fields left out" : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  const details = res ? (
    <>
      {/* The call that gave this answer, kept out of the narrow bar. */}
      {live && liveShape === "kit" && (
        <span className="mb-1 block">
          {at.returns === "list" ? (
            <>The query awaited gives the rows, the shape your code gets.</>
          ) : (
            <>
              What <b className="mono">{METHOD[at.returns]}</b> returns, the shape your code gets.
            </>
          )}
        </span>
      )}
      {live ? (
        res.trace.map((t) => (
          <span key={t.name} className="block">
            <b className="mono">{t.name}</b> {t.ms} ms
            {t.detail && <span className="tip-k">{t.detail}</span>}
          </span>
        ))
      ) : (
        <span className="block">Rows captured when the site was built. Try it asks IGDB for real.</span>
      )}
      {listed && (
        <span className="mt-1 block">
          {res.count} {s.endpoint.replace(/_/g, " ")}, {(res.bytes / 1024).toFixed(1)} kB
          {live ? `, ${ms} ms` : ""}
          {at.sort
            ? `, by ${at.sort.field} ${at.sort.dir === "asc" ? "ascending" : "descending"}`
            : ", in IGDB's order"}
          . limit {at.limit}, offset {at.offset}: page {fmt(Math.floor(at.offset / at.limit) + 1)}
          {knownTotal ? ` of ${fmt(Math.ceil(res.total / at.limit))}` : ""}.{" "}
          {live && liveShape === "raw"
            ? "IGDB sends the total in the x-count header, beside the rows."
            : "To read them all, igdb-kit's iterate() pages by id."}
        </span>
      )}
      {gaps && <span className="mt-1 block">{gaps}</span>}
      {res.missing.length > 0 && (
        <span className="mt-1 block">
          Some linked rows are not in the sample ({res.missing.join(", ")}): their ids are shown instead.
        </span>
      )}
    </>
  ) : null;
  return (
    <section className="panel" aria-label="Response">
      {/* One row: what answered, its size and time (details in a bubble),
          the tools of the answer, then the view. The rows stay for the JSON. */}
      <div className="panel-head">
        <Seg
          label="Answer"
          options={[
            ["kit", "igdb-kit"],
            ["raw", "Raw API"],
          ]}
          value={shape}
          onChange={(v) => {
            setSrc(v);
            if (v === "raw") setView("json");
          }}
        />
        {busy ? (
          <span className="note">Running</span>
        ) : failed ? (
          <span className="status bad">Failed</span>
        ) : live ? (
          <span className="status" {...hov("200 OK: IGDB answered", false)}>
            <span className="sr">200 OK</span>
          </span>
        ) : hasRows ? (
          <span className="badge">Example</span>
        ) : (
          <span className="note">Not run yet</span>
        )}
        {/* An answer to an older query is not described: "Run again" says it. */}
        {!busy && !failed && res && hasRows && !stale && (
          <span className="note sum min-w-0 truncate" {...hov(details)}>
            {summary}
          </span>
        )}
        {/* Said in the bar, not in a banner over the answer. */}
        {stale && !busy && hasRows && (
          <button
            type="button"
            className="link-btn stale-btn"
            {...hov("The query changed since this answer", false)}
            onClick={again}
          >
            Run again
          </button>
        )}
        {listed && !busy && !failed && !stale && (
          <span className="pager flex flex-none">
            <button
              type="button"
              className="icon-btn"
              aria-label="Previous page"
              disabled={at.offset === 0}
              {...hov(
                at.offset === 0
                  ? "This is the first page"
                  : `Rows ${fmt(Math.max(0, at.offset - at.limit) + 1)} and on`,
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
                lastPage
                  ? "This is the last page"
                  : `Rows ${fmt(at.offset + at.limit + 1)} and on: offset ${at.offset + at.limit}`,
                false,
              )}
              onClick={() => page(1)}
            >
              <Chevron />
            </button>
          </span>
        )}
        <span className="push" />
        {!busy && !failed && res && hasRows && view === "json" && (
          <>
            {find !== null ? (
              <input
                // biome-ignore lint/a11y/noAutofocus: opened by the find button, to type at once
                autoFocus
                className="ctl sm find"
                placeholder="Find in response"
                aria-label="Find in response"
                value={find}
                onChange={(e) => setFind(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && setFind(null)}
                onBlur={() => !find && setFind(null)}
              />
            ) : (
              <button
                type="button"
                className="icon-btn"
                aria-label="Find in response"
                {...hov("Find in response", false)}
                onClick={() => setFind("")}
              >
                <Find />
              </button>
            )}
            <button
              type="button"
              className="icon-btn fold-btn"
              aria-label={collapse % 2 ? "Expand all" : "Collapse all"}
              {...hov(collapse % 2 ? "Expand all" : "Collapse all", false)}
              onClick={() => setCollapse((n) => n + 1)}
            >
              <Fold open={collapse % 2 === 1} />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={copiedRes ? "Copied" : "Copy the response"}
              {...hov(copiedRes ? "Copied" : "Copy the response", false)}
              onClick={() =>
                navigator.clipboard
                  ?.writeText(text)
                  .then(() => {
                    setCopiedRes(true);
                    setTimeout(() => setCopiedRes(false), 1500);
                  })
                  .catch(() => {})
              }
            >
              {copiedRes ? <Check /> : <Copy />}
            </button>
          </>
        )}
        {shape === "kit" && (
          <button
            type="button"
            className="icon-btn"
            aria-pressed={view === "type"}
            aria-label="The type igdb-kit returns"
            {...hov(view === "type" ? "Back to the JSON" : "The TypeScript type igdb-kit returns", false)}
            onClick={() => setView(view === "type" ? "json" : "type")}
          >
            <Braces />
          </button>
        )}
      </div>
      {/* Where the two answers differ, said once above the raw one. */}
      {shape === "raw" && RAW_NOTE[ranReturns] && <div className="raw-note">{RAW_NOTE[ranReturns]}</div>}
      {el}
      {busy && view === "json" && <Skeleton />}
      {!busy && failed && view === "json" && (
        <div className="empty">
          {failed}
          <div>
            <button type="button" className="btn retry" onClick={again}>
              Retry
            </button>
          </div>
        </div>
      )}
      {!busy && !failed && res && hasRows && view === "json" && (
        <>
          <JsonView key={ranFor} data={shown} find={find ?? ""} collapse={collapse} endpoint={s.endpoint} />
        </>
      )}
      {view === "type" && <TypeView endpoint={s.endpoint} />}
      {!busy && !failed && !hasRows && view === "json" && (
        <div className="empty">
          {live
            ? `No ${s.endpoint.replace(/_/g, " ")} match this query. Loosen a condition and try again.`
            : "No example for this query yet. Press Try it to run it, or open Type to see the shape of the answer."}
        </div>
      )}
      {!RELAY && <link rel="prefetch" href={`${BASE}/sample/${s.endpoint}.json`} />}
    </section>
  );
}

// Drawn with the response's own lines at their real size, so nothing moves
// when the answer replaces it.
function Skeleton() {
  const w = [18, 62, 48, 70, 40, 56, 30, 12, 62, 44, 66, 38, 52, 28, 12];
  return (
    <div className="json sk-lines" aria-label="Loading the response" role="status">
      {w.map((x, i) => (
        <div
          key={i}
          className="sk"
          style={{
            width: `${x}%`,
            marginLeft: i === 0 || i === w.length - 1 ? 0 : i % 7 === 1 ? "2ch" : "4ch",
          }}
        />
      ))}
    </div>
  );
}
