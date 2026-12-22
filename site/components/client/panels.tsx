"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { RELAY, readCreds } from "@/lib/creds";
import { BASE, type Result, run } from "@/lib/engine";
import { apicalypse, curlCode, fetchCode, highlight, kitCode, noValue } from "@/lib/query";
import { runLive } from "@/lib/relay";
import { Check, Copy, Find, Lines, Play } from "./icons";
import { JsonView, TypeView } from "./json";
import { Seg } from "./seg";
import { useQ } from "./store";

type Tab = "kit" | "apicalypse" | "curl" | "fetch";

export function CodePanel() {
  const { s, field, constOf, run: go, errors, busy } = useQ();
  const [tab, setTab] = useState<Tab>("kit");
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
        <button
          type="button"
          className="icon-btn push"
          aria-label={copied === "code" ? "Copied" : "Copy the code"}
          onClick={() => copy(code, "code")}
        >
          {copied === "code" ? <Check /> : <Copy />}
        </button>
      </div>
      <pre className="code">
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: escaped by highlight() */}
        <code dangerouslySetInnerHTML={{ __html: highlight(code) }} />
      </pre>
      <div className="panel-foot">
        <button
          type="button"
          className="btn ghost"
          onClick={() =>
            copy(
              `igdb-kit ${s.endpoint} query.\n\nTypeScript:\n${kitCode(s, field, constOf)}\n\nApicalypse body:\n${body}`,
              "ai",
            )
          }
        >
          {copied === "ai" ? <Check /> : <Lines />} {copied === "ai" ? "Copied" : "Copy for AI"}
        </button>
        {blocked ? (
          <span className="note err">{blocked}</span>
        ) : (
          empty > 0 && (
            <span className="note">
              {empty === 1 ? "A condition has" : `${empty} conditions have`} no value yet: left out of the
              code.
            </span>
          )
        )}
        <button
          type="button"
          className="btn primary push"
          disabled={Boolean(blocked) || busy}
          aria-busy={busy}
          onClick={go}
        >
          <Play /> {busy ? "Running" : "Try it"}
        </button>
      </div>
    </section>
  );
}

export function ResponsePanel() {
  const { s, first, ran, run: again, busy, setBusy, field } = useQ();
  const fieldRef = useRef(field);
  fieldRef.current = field;
  const [res, setRes] = useState<Result | null>(first);
  // Until Try it runs, the panel shows the rows captured when the site was
  // built, labelled as an example: no status, no timing, nothing that reads
  // as a request the visitor did not make.
  const [live, setLive] = useState(false);
  // The query the answer on screen came from: once the query changes, the
  // panel says the answer is for the previous one.
  const [ranFor, setRanFor] = useState(() => JSON.stringify(s));
  const stale = JSON.stringify(s) !== ranFor;
  const [copiedRes, setCopiedRes] = useState(false);
  // IGDB leaves out a field a row has no value for, rather than sending
  // null: rows of one answer can differ, which reads as a bug unless said.
  const gaps = (() => {
    const rows = Array.isArray(res?.data) ? (res.data as Record<string, unknown>[]) : [];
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
  useEffect(() => {
    if (!ran) return;
    const q = sRef.current;
    setBusy(true);
    setFailed(null);
    // The real relay answers in under a second; past ten seconds the
    // visitor gets an error and a way to try again rather than a spinner.
    const late = new Promise<never>((_, no) =>
      setTimeout(() => no(new Error("IGDB did not answer within 10 seconds.")), 10000),
    );
    Promise.race([RELAY || readCreds() ? runLive(q, fieldRef.current) : run(q), late])
      .then((r) => {
        setRes(r);
        setLive(true);
        setView("json");
        setRanFor(JSON.stringify(q));
      })
      .catch((e: Error) => {
        setRes(null);
        setFailed(e.message || "The request failed.");
      })
      .finally(() => setBusy(false));
  }, [ran, setBusy]);
  const text = useMemo(() => (res ? JSON.stringify(res.data, null, 2) : ""), [res]);
  return (
    <section className="panel" aria-label="Response">
      <div className="panel-head">
        {busy ? (
          <span className="note">Running</span>
        ) : failed ? (
          <span className="status bad">Failed</span>
        ) : live ? (
          <span className="status">200 OK</span>
        ) : hasRows ? (
          <span className="badge">Example</span>
        ) : (
          <span className="note">Not run yet</span>
        )}
        <span className="push" />
        <Seg
          label="View"
          options={[
            ["json", "JSON"],
            ["type", "Type"],
          ]}
          value={view}
          onChange={setView}
        />
      </div>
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
          {stale && !busy && (
            <div className="stale">
              The query changed since this answer.{" "}
              <button type="button" className="link-btn" onClick={again}>
                Try it again
              </button>
            </div>
          )}
          {live && (
            <div className="trace">
              {res.trace.map((t) => (
                <div className="row" key={t.name}>
                  <span className={`dot${t.ok ? " ok" : ""}`} />
                  <span className="mono">
                    {t.name}
                    <small className="sans">{t.detail}</small>
                  </span>
                  <span className="note">{t.ms} ms</span>
                </div>
              ))}
              {res.missing.length > 0 && (
                <div className="note">
                  Some linked rows are not in the sample ({res.missing.join(", ")}): their ids are shown
                  instead.
                </div>
              )}
            </div>
          )}
          <div className="panel-head ruled">
            <span className="note">
              {live ? "" : "Captured at build, "}
              {res.data && typeof res.data === "object" && "count" in (res.data as object)
                ? "count"
                : `${res.count} ${s.endpoint.replace(/_/g, " ")}`}
              , {(res.bytes / 1024).toFixed(1)} kB
            </span>
            <span className="push" />
            {find !== null ? (
              <input
                className="ctl sm find"
                placeholder="Find in response"
                value={find}
                onChange={(e) => setFind(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && setFind(null)}
              />
            ) : (
              <button
                type="button"
                className="icon-btn"
                aria-label="Find in response"
                onClick={() => setFind("")}
              >
                <Find />
              </button>
            )}
            <button type="button" className="btn ghost sm" onClick={() => setCollapse((n) => n + 1)}>
              {collapse % 2 ? "Expand all" : "Collapse all"}
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={copiedRes ? "Copied" : "Copy the response"}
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
          </div>
          {gaps && <div className="gaps">{gaps}</div>}
          <JsonView data={res.data} find={find ?? ""} collapse={collapse} endpoint={s.endpoint} />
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
