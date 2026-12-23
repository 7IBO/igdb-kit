"use client";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { apicalypse, curlCode, EMPTY_BODY, fetchCode, kitCode, sentCode } from "@/lib/code";
import { hanging } from "@/lib/hanging";
import { filled } from "@/lib/ops";
import { searchNote } from "@/lib/query";
import { HeavyNote, useWeight } from "./heavy";
import { Check, Copy, Lines, Play } from "./icons";
import { Seg } from "./seg";
import { CLOSED_NOTE, useQ } from "./store";
import { useTip } from "./tip";

export function CodePanel() {
  const { s, field, constOf, run: go, blocked, busy, tab, setTab, lastRun } = useQ();
  const { hov, el } = useTip();
  const [copied, setCopied] = useState<"code" | "ai" | null>(null);
  const body = apicalypse(s, field);
  // After a Try it of this very query that took several requests, the raw
  // tabs show those requests; before, a call igdb-kit splits says so.
  const real = lastRun && lastRun.for === JSON.stringify(s) && lastRun.sent.length > 1 ? lastRun.sent : null;
  const named = s.where.some((c) => c.op === "named" && filled(c));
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
  const far = searchNote(s, field);
  const weight = useWeight();
  const split = named && tab !== "kit" && !real;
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
      {el}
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
          {...hov(copied === "ai" ? "Copied" : "Copy for AI: the code and the query", false)}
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
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: escaped by hanging() */}
        <code dangerouslySetInnerHTML={{ __html: hanging(code) }} />
      </pre>
      {/* Said only when there is something to say: the head holds the actions. */}
      {(blocked || far || split || weight) && (
        <div className="panel-foot">
          {blocked || far ? (
            <span className={cn("note", blocked !== CLOSED_NOTE && "err")}>{blocked || far}</span>
          ) : weight ? (
            <HeavyNote weight={weight} />
          ) : (
            <span className="note">igdb-kit finds the ids of the names first: 2 requests</span>
          )}
        </div>
      )}
    </section>
  );
}
