"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { BASE, type Result, run } from "@/lib/engine";
import { apicalypse, curlCode, fetchCode, highlight, kitCode } from "@/lib/query";
import { Check, Copy, Find, Lines, Lock, Play } from "./icons";
import { JsonView, TypeView } from "./json";
import { Seg } from "./seg";
import { useQ } from "./store";

export function KeyCard() {
  const [own, setOwn] = useState(false);
  return (
    <section className="card" style={{ padding: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 500 }}>
        <Lock /> Shared docs key
        <span className="note" style={{ marginLeft: "auto", fontWeight: 400 }}>Preview: answers from a sample</span>
      </div>
      <p style={{ margin: "8px 0 12px", fontSize: 12.5, color: "var(--tx2)" }}>
        {own
          ? "On the real site your Client ID and secret stay in this tab (sessionStorage) and go straight to Twitch and IGDB through the relay. This preview has no relay, so it keeps answering from the sample."
          : "Nothing to enter. On the real site requests go through igdb-kit.7ibo.dev with the docs key, shared by every visitor. This preview answers from 500 real games captured on 22/12/2026, in your browser."}
      </p>
      <button type="button" className="btn" onClick={() => setOwn(!own)}>{own ? "Use the shared key" : "Use your own Twitch key"}</button>
    </section>
  );
}

type Tab = "kit" | "apicalypse" | "curl" | "fetch";

export function CodePanel() {
  const { s, field, constOf, run: go, errors, busy } = useQ();
  const [tab, setTab] = useState<Tab>("kit");
  const [copied, setCopied] = useState(false);
  const body = apicalypse(s, field);
  const code = tab === "kit" ? kitCode(s, field, constOf) : tab === "apicalypse" ? body : tab === "curl" ? curlCode(s, body) : fetchCode(s, body);
  const blocked = Object.values(errors).find(Boolean);
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };
  return (
    <section className="panel" aria-label="Code">
      <div className="panel-head">
        <Seg label="Language" options={[["kit", "igdb-kit"], ["apicalypse", "Apicalypse"], ["curl", "curl"], ["fetch", "fetch"]]} value={tab} onChange={setTab} />
        <button type="button" className="icon-btn" style={{ marginLeft: "auto" }} aria-label="Copy the code" onClick={() => copy(code)}>{copied ? <Check /> : <Copy />}</button>
      </div>
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: escaped by highlight() */}
      <pre className="code"><code dangerouslySetInnerHTML={{ __html: highlight(code) }} /></pre>
      <div className="panel-foot">
        <button type="button" className="btn ghost" onClick={() => copy(`igdb-kit ${s.endpoint} query.\n\nTypeScript:\n${kitCode(s, field, constOf)}\n\nApicalypse body:\n${body}`)}><Lines /> Copy for AI</button>
        {blocked && <span className="note" style={{ color: "var(--err)" }}>{blocked}</span>}
        <button type="button" className="btn primary" style={{ marginLeft: "auto" }} disabled={Boolean(blocked) || busy} aria-busy={busy} onClick={go}><Play /> {busy ? "Running" : "Try it"}</button>
      </div>
    </section>
  );
}

export function ResponsePanel() {
  const { s, first, ran, run: again, busy, setBusy } = useQ();
  const [res, setRes] = useState<Result | null>(first);
  const [failed, setFailed] = useState<string | null>(null);
  const [view, setView] = useState<"json" | "type">("json");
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
    const late = new Promise<never>((_, no) => setTimeout(() => no(new Error("IGDB did not answer within 10 seconds.")), 10000));
    Promise.race([run(q, null), late])
      .then((r) => setRes(r))
      .catch((e: Error) => { setRes(null); setFailed(e.message || "The request failed."); })
      .finally(() => setBusy(false));
  }, [ran, setBusy]);
  const text = useMemo(() => (res ? JSON.stringify(res.data, null, 2) : ""), [res]);
  return (
    <section className="panel" aria-label="Response" style={{ flex: 1 }}>
      <div className="panel-head">
        {busy ? <span className="note">Running</span> : failed ? <span className="status bad">Failed</span> : res ? <span className="status">200 OK</span> : <span className="note">Not run yet</span>}
        <span style={{ marginLeft: "auto" }} />
        <Seg label="View" options={[["json", "JSON"], ["type", "Type"]]} value={view} onChange={setView} />
      </div>
      {busy && view === "json" && <Skeleton />}
      {!busy && failed && view === "json" && (
        <div className="empty">
          {failed} Nothing was counted against your limit.
          <div><button type="button" className="btn" style={{ marginTop: 12 }} onClick={again}>Retry</button></div>
        </div>
      )}
      {!busy && !failed && res && view === "json" && (
        <>
          <div className="trace">
            {res.trace.map((t) => (
              <div className="row" key={t.name}>
                <span className={`dot${t.ok ? " ok" : ""}`} />
                <span className="mono">{t.name}<small style={{ fontFamily: "var(--font-geist-sans)" }}>{t.detail}</small></span>
                <span className="note">{t.ms} ms</span>
              </div>
            ))}
            {res.missing.length > 0 && <div className="note">Some linked rows are not in the sample ({res.missing.join(", ")}): their ids are shown instead.</div>}
          </div>
          <div className="panel-head" style={{ borderBottom: "1px solid var(--line)" }}>
            <span className="note">{s.returns === "count" ? "Count" : `${res.count} ${s.endpoint.replace(/_/g, " ")}`}, {(res.bytes / 1024).toFixed(1)} kB</span>
            <span style={{ marginLeft: "auto" }} />
            {find !== null ? (
              <input className="ctl" autoFocus style={{ height: 28, width: 160 }} placeholder="Find in response" value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setFind(null)} />
            ) : (
              <button type="button" className="icon-btn" aria-label="Find in response" onClick={() => setFind("")}><Find /></button>
            )}
            <button type="button" className="btn ghost" style={{ height: 28 }} onClick={() => setCollapse((n) => n + 1)}>Collapse all</button>
            <button type="button" className="icon-btn" aria-label="Copy the response" onClick={() => navigator.clipboard?.writeText(text).catch(() => {})}><Copy /></button>
          </div>
          <JsonView data={res.data} find={find ?? ""} collapse={collapse} endpoint={s.endpoint} />
        </>
      )}
      {view === "type" && <TypeView endpoint={s.endpoint} />}
      {!busy && !failed && !res && view === "json" && (
        <div className="empty">
          Press Try it to run this query. In this preview the answer comes from a sample of real IGDB rows, computed in your browser; the real site asks IGDB through the docs relay.
        </div>
      )}
      <link rel="prefetch" href={`${BASE}/sample/${s.endpoint}.json`} />
    </section>
  );
}

// Drawn with the response's own lines at their real size, so nothing moves
// when the answer replaces it.
function Skeleton() {
  const w = [18, 62, 48, 70, 40, 56, 30, 12, 62, 44, 66, 38, 52, 28, 12];
  return (
    <div className="json sk-lines" aria-label="Loading the response" role="status">
      {w.map((x, i) => <div key={i} className="sk" style={{ width: `${x}%`, marginLeft: i === 0 || i === w.length - 1 ? 0 : i % 7 === 1 ? "2ch" : "4ch" }} />)}
    </div>
  );
}
