"use client";
import { useEffect, useState } from "react";
import {
  apicalypse,
  curlCode,
  EMPTY_BODY,
  fetchCode,
  filled,
  highlight,
  kitCode,
  searchNote,
  sentCode,
} from "@/lib/query";
import { Check, Copy, Lines, Play } from "./icons";
import { Seg } from "./seg";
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
  const blocked = Object.values(errors).find(Boolean);
  const far = searchNote(s, field);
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
      {(blocked || far || (named && tab !== "kit" && !real)) && (
        <div className="panel-foot">
          {blocked || far ? (
            <span className="note err">{blocked || far}</span>
          ) : (
            <span className="note">
              The same filter in one request, on the names. igdb-kit sends two: the ids of the names first,
              then this filter on those ids. Try it shows both.
            </span>
          )}
        </div>
      )}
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
