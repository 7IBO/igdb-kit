"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { openKeyMenu, RELAY, readCreds } from "@/lib/creds";
import { BASE, type KitError, type Result, rawOf, run } from "@/lib/engine";
import { apicalypse, curlCode, EMPTY_BODY, fetchCode, highlight, kitCode, sentCode } from "@/lib/query";
import { KEY_REFUSED, runLive, type Shape } from "@/lib/relay";
import { Braces, Check, Chevron, Copy, Find, Fold, Lines, Play } from "./icons";
import { JsonView, TypeView } from "./json";
import { Seg } from "./seg";
import { SentList } from "./sent";
import { useQ } from "./store";
import { useTip } from "./tip";

export function CodePanel() {
  const { s, field, constOf, run: go, errors, busy, tab, setTab, lastRun } = useQ();
  const { hov, el } = useTip();
  const [copied, setCopied] = useState<"code" | "ai" | null>(null);
  const body = apicalypse(s, field);
  // After a Try it of this very query that took several requests, the raw
  // tabs show those requests; before, a call igdb-kit splits says so.
  const real = lastRun && lastRun.for === JSON.stringify(s) && lastRun.sent.length > 1 ? lastRun.sent : null;
  const named = s.where.some((c) => c.op === "named" && c.values.length);
  const code =
    tab === "kit"
      ? kitCode(s, field, constOf)
      : real
        ? sentCode(tab, real)
        : tab === "apicalypse"
          ? body || (s.returns === "count" ? `// POST /${s.endpoint}/count\n${EMPTY_BODY}` : "")
          : tab === "curl"
            ? curlCode(s, body)
            : fetchCode(s, body);
  const blocked = Object.values(errors).find(Boolean);
  // Ctrl+Enter (⌘+Enter on a Mac) runs the query from anywhere on the page,
  // as in most API playgrounds.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !blocked && !busy) {
        e.preventDefault();
        go();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [blocked, busy, go]);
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
          // aria-disabled, not disabled: a disabled button drops the focus to
          // the page, and a keyboard user then starts again from the top.
          aria-disabled={Boolean(blocked) || busy}
          aria-busy={busy}
          aria-keyshortcuts="Control+Enter"
          title="Ctrl Enter"
          onClick={() => {
            if (!blocked && !busy) go();
          }}
        >
          <Play /> {busy ? "Running" : "Try it"}
        </button>
      </div>
      <pre className="code">
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: escaped by highlight() */}
        <code dangerouslySetInnerHTML={{ __html: hanging(code) }} />
      </pre>
      {/* Said only when there is something to say: the head holds the actions. */}
      {(blocked || (named && tab !== "kit" && !real)) && (
        <div className="panel-foot">
          {blocked ? (
            <span className="note err">{blocked}</span>
          ) : (
            <span className="note">
              The same filter in one request, on the names. igdb-kit sends two: the ids of the names first,
              then this filter on those ids. Try it shows both.
            </span>
          )}
        </div>
      )}
      {el}
    </section>
  );
}

// A line too long for the panel wraps under its own start, two characters
// in, as a formatter would indent it, never back at the left edge.
function hanging(code: string) {
  return code
    .split("\n")
    .map((l) => {
      const n = (l.match(/^ */)?.[0].length ?? 0) + 2;
      return `<span class="cl" style="padding-left:${n}ch;text-indent:-${n}ch">${highlight(l) || " "}</span>`;
    })
    .join("");
}

const RAW_NOTE: Partial<Record<string, string>> = {
  list: "The same rows igdb-kit gives when the query is awaited; IGDB adds the total in its x-count header.",
  count: "IGDB sends { count }; igdb-kit's count() returns the number.",
  first: "IGDB sends a list of one; igdb-kit's first() returns the row, or null.",
  total:
    "IGDB sends the rows and the total in its x-count header; igdb-kit's withCount() returns { data, total, offset, limit, hasMore }.",
};

export function ResponsePanel() {
  const { s, set, first, ran, run: again, busy, setBusy, src, setSrc, setLastRun } = useQ();
  // What igdb-kit returns first; what IGDB's API sends on demand, or when a
  // code tab without igdb-kit is chosen.
  const shape: Shape = src;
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
  // One run holds both views. Before any run, the raw view is the example
  // in IGDB's shape; after one, it is what IGDB answered to each request
  // igdb-kit sent, and a list of them when there were several.
  const sent = live ? res?.sent : undefined;
  const many = shape === "raw" && sent !== undefined && sent.length > 1;
  const kitErr = live && shape === "kit" ? res?.kitError : undefined;
  // The dot says how the shown answer went: igdb-kit's error in its view, the
  // last request's status in the raw one (403 for a table of a paid tier).
  const lastSent = res?.sent?.at(-1);
  const answered = !live
    ? 0
    : shape === "kit"
      ? res?.kitError
        ? (res.kitError.status ?? 400)
        : 200
      : (lastSent?.status ?? 200);
  const answeredWhat =
    shape === "kit" ? `igdb-kit threw ${res?.kitError?.name ?? "an error"}` : "IGDB refused the request";
  const one = shape === "raw" && sent?.length === 1 ? sent[0] : undefined;
  const shown = !res
    ? null
    : shape === "kit"
      ? res.data
      : sent
        ? (one?.data ?? null)
        : rawOf(ranReturns, res.data);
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
      setBusy(true);
      setFailed(null);
      // The real relay answers in under a second; past ten seconds the
      // visitor gets an error and a way to try again rather than a spinner.
      const late = new Promise<never>((_, no) =>
        setTimeout(() => no(new Error("IGDB did not answer within 10 seconds.")), 10000),
      );
      const ask = RELAY || readCreds() ? runLive(q) : run(q);
      Promise.race([ask, late])
        .then((r) => {
          setRes(r);
          setLive(true);
          setLastRun(r.sent ? { for: JSON.stringify(q), sent: r.sent } : null);
          setView("json");
          setRanFor(JSON.stringify(q));
        })
        .catch((e: Error) => {
          setRes(null);
          setFailed(e.message || "The request failed.");
        })
        .finally(() => setBusy(false));
    },
    [setBusy, setLastRun],
  );
  useEffect(() => {
    if (ran) go(sRef.current);
  }, [ran, go]);
  const text = useMemo(() => (shown === null ? "" : JSON.stringify(shown, null, 2)), [shown]);
  const { hov, el } = useTip();
  const counted = ranReturns === "count";
  const ms = res?.trace.reduce((n, t) => n + t.ms, 0) ?? 0;
  // Where the answer stands in the whole list: its rows, of how many, in
  // which order. The query it came from, not the builder's current one.
  const at = JSON.parse(ranFor) as typeof s;
  // The raw view's total is IGDB's x-count header; with several requests
  // there is no one total, and no range.
  const total = shape === "raw" && sent ? (one?.total ?? null) : (res?.total ?? null);
  const listed = res && !counted && at.returns !== "first" && res.count > 0 && !many;
  const fmt = (n: number) => n.toLocaleString("en-US");
  // An awaited query and first() return rows without a total: only
  // withCount(), and IGDB's x-count header on the raw answer, give one.
  const knownTotal = at.returns === "total" || shape === "raw";
  const range = listed
    ? `${fmt(at.offset + 1)}–${fmt(at.offset + res.count)}${knownTotal && total !== null ? ` of ${fmt(total)}` : ""}`
    : "";
  const lastPage = knownTotal ? at.offset + (res?.count ?? 0) >= (total ?? 0) : (res?.count ?? 0) < at.limit;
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
        many
          ? `${sent?.length} requests`
          : counted || at.returns === "first"
            ? ""
            : listed
              ? range
              : `${res.count} ${s.endpoint.replace(/_/g, " ")}`,
        listed || many || counted || at.returns === "first" ? "" : `${(res.bytes / 1024).toFixed(1)} kB`,
        live && !listed ? `${ms} ms` : "",
        live && !listed && res.trace.some((t) => t.detail?.startsWith("Served from the docs cache"))
          ? "from cache"
          : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  const details = res ? (
    <>
      {/* The call that gave this answer, kept out of the narrow bar. */}
      {live && shape === "kit" && (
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
          {knownTotal && total !== null ? ` of ${fmt(Math.ceil(total / at.limit))}` : ""}.{" "}
          {live && shape === "raw"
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
        ) : live && answered >= 400 ? (
          <span className="status bad" {...hov(`${answered}: ${answeredWhat}`, false)}>
            <span className="sr">{answered}</span>
          </span>
        ) : live ? (
          <span className="status" {...hov("200 OK: IGDB answered", false)}>
            <span className="sr">200 OK</span>
          </span>
        ) : hasRows ? (
          <span className="badge">Example</span>
        ) : (
          <span className="note">Not run yet</span>
        )}
        {/* Read out by a screen reader when a run ends: the answer or the error. */}
        <span className="sr" aria-live="polite">
          {busy
            ? "Running"
            : failed
              ? `Failed: ${failed}`
              : kitErr
                ? `${kitErr.name}: ${kitErr.message}`
                : live
                  ? `Answered: ${summary}`
                  : ""}
        </span>
        {/* An answer to an older query is not described: "Run again" says it. */}
        {!busy && !failed && res && hasRows && !stale && (
          <span className="note sum min-w-0 truncate" {...hov(details)}>
            {summary}
          </span>
        )}
        {/* Said in the bar, not in a banner over the answer. */}
        {stale && live && !busy && hasRows && (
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
      {shape === "raw" && !many && !one?.status.toString().startsWith("4") && RAW_NOTE[ranReturns] && (
        <div className="raw-note">{RAW_NOTE[ranReturns]}</div>
      )}
      {shape === "raw" && one && one.status >= 400 && (
        <div className="raw-note">
          igdb-kit stopped this query before sending it. Written by hand and sent as is, IGDB answers{" "}
          {one.status}:
        </div>
      )}
      {el}
      {busy && view === "json" && <Skeleton />}
      {!busy && failed && view === "json" && (
        <div className="empty">
          {failed}
          <div>
            {failed === KEY_REFUSED ? (
              <button type="button" className="btn retry" onClick={openKeyMenu}>
                Change key
              </button>
            ) : (
              <button type="button" className="btn retry" onClick={again}>
                Retry
              </button>
            )}
          </div>
        </div>
      )}
      {!busy && !failed && res && view === "json" && many && sent && (
        <SentList key={ranFor} sent={sent} endpoint={s.endpoint} bodies={false} />
      )}
      {!busy && !failed && res && view === "json" && kitErr && <KitErrorView error={kitErr} />}
      {!busy && !failed && res && (hasRows || one) && view === "json" && !many && !kitErr && (
        <JsonView key={ranFor} data={shown} find={find ?? ""} collapse={collapse} endpoint={s.endpoint} />
      )}
      {!busy && !failed && res && view === "json" && shape === "raw" && sent?.length === 0 && (
        <div className="empty">igdb-kit stopped this query before sending it, and IGDB was not asked.</div>
      )}
      {view === "type" && <TypeView endpoint={s.endpoint} />}
      {!busy &&
        !failed &&
        !hasRows &&
        !kitErr &&
        !one &&
        !many &&
        !(shape === "raw" && sent?.length === 0) &&
        view === "json" && (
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

// What igdb-kit threw before sending anything: the visitor's query is the
// cause, so it is said as igdb-kit says it, with its suggestions.
function KitErrorView({ error }: { error: KitError }) {
  return (
    <div className="kit-error" role="alert">
      <p>
        <b className="mono">{error.name}</b> {error.message}
      </p>
      {error.suggestions && error.suggestions.length > 0 && (
        <p className="note">Did you mean: {error.suggestions.join(", ")}?</p>
      )}
      {error.name === "TierError" && (
        <p className="note">
          IGDB keeps this table for a paid tier: the free key of a Twitch app, the docs' one included, gets
          403. igdb-kit throws TierError, so your code can tell it from a wrong query.
        </p>
      )}
      <p className="note">
        {error.before
          ? "igdb-kit sent nothing to IGDB. Raw API shows what IGDB answers to the same query written by hand."
          : "Raw API shows the requests igdb-kit sent before it stopped, and IGDB's answers."}
      </p>
    </div>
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
