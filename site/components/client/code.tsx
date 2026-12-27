"use client";
import { Fragment, useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { apicalypse, curlCode, EMPTY_BODY, fetchCode, kitCode, pathOf, readable, sentCode } from "@/lib/code";
import { hanging } from "@/lib/hanging";
import type { InkLang } from "@/lib/ink";
import { CLOSED_NOTE } from "@/lib/links";
import { filled } from "@/lib/ops";
import { searchNote } from "@/lib/query";
import { LANGUAGE, TOKEN } from "@/lib/way";
import { HeavyNote, useWeight } from "./heavy";
import { Check, Copy, Lines, Play } from "./icons";
import { Seg } from "./seg";
import { TABS, type Tab, useQ } from "./store";
import { useTip } from "./tip";
import { VersionLink } from "./version-link";

const Code = ({ of, lang }: { of: string; lang: InkLang }) => (
  <pre className="code">
    {/* biome-ignore lint/security/noDangerouslySetInnerHtml: escaped by hanging() */}
    <code dangerouslySetInnerHTML={{ __html: hanging(of, lang) }} />
  </pre>
);
const LinkTo = ({ to: { href, text } }: { to: typeof TOKEN }) => (
  <VersionLink href={href}>{text}</VersionLink>
);

export function CodePanel() {
  const { s, field, constOf, run: go, blocked, busy, tab, setTab, lastRun } = useQ();
  const { hov, el } = useTip();
  const [copied, setCopied] = useState<"code" | "ai" | null>(null);
  const body = apicalypse(s, field);
  // After a Try it of this very query that took several requests, the raw
  // tabs show those requests; before, a call igdb-kit splits says so.
  const real = lastRun && lastRun.for === JSON.stringify(s) && lastRun.sent.length > 1 ? lastRun.sent : null;
  const named = s.where.some((c) => c.op === "named" && filled(c));
  const raw: { [T in Exclude<Tab, "kit">]: string } = {
    fetch: fetchCode(s, body),
    apicalypse: body,
    curl: curlCode(s, body),
  };
  // Empty for the Apicalypse of a count of every row, which IGDB takes with no body.
  const codeOf = (t: Tab) => (t === "kit" ? kitCode(s, field, constOf) : real ? sentCode(t, real) : raw[t]);
  const far = searchNote(s, field);
  const weight = useWeight();
  const split = named && tab !== "kit" && !real;
  // Ctrl+Enter (⌘+Enter on a Mac) runs the query from anywhere on the page,
  // as in most API playgrounds.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      go();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [go]);
  const copy = async (text: string, what: "code" | "ai") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 1500);
    } catch {}
  };
  return (
    <section className="panel" aria-label="Code" data-ways={TABS.join(" ")}>
      {el}
      <div className="panel-head">
        <Seg
          label="Written with"
          options={[
            ["kit", "igdb-kit"],
            ["fetch", "fetch"],
            ["apicalypse", "Apicalypse"],
            ["curl", "curl"],
          ]}
          value={tab}
          onChange={setTab}
        />
        <span className="push" />
        <button
          type="button"
          className="icon-btn for-ai"
          {...hov(copied === "ai" ? "Copied" : "Copy for AI: the code and the query", false)}
          aria-label={copied === "ai" ? "Copied" : "Copy for AI"}
          onClick={() =>
            copy(
              `igdb-kit ${s.endpoint} query.\n\nTypeScript:\n${kitCode(s, field, constOf)}\n\nApicalypse body:\n${body || "none, which counts every row"}`,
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
          aria-disabled={!codeOf(tab)}
          onClick={() => codeOf(tab) && copy(codeOf(tab), "code")}
        >
          {copied === "code" ? <Check /> : <Copy />}
        </button>
        <button
          type="button"
          className="btn primary"
          // aria-disabled, not disabled: a disabled button drops the focus to
          // the page, and a keyboard user then starts again from the top.
          aria-disabled={Boolean(blocked)}
          aria-busy={busy}
          aria-keyshortcuts="Control+Enter"
          title="Ctrl Enter"
          onClick={go}
        >
          <Play /> <span className="word">Try it</span>
        </button>
      </div>
      {/* The styles show the one chosen, from the first paint: written once React comes, it would move the answer. */}
      {TABS.map((t) => (
        <div key={t} className="way" data-way={t}>
          {t === "apicalypse" ? (
            // Each request under where it goes, with the number its answer has when there are several.
            (real ?? [{ path: pathOf(s), body }]).map((r, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: two requests can be the same, and their order never moves
              <Fragment key={i}>
                <div className="way-to">
                  {real && <span className="n">{i + 1}</span>}
                  <span>POST /{r.path}</span>
                  {i === 0 && <LinkTo to={LANGUAGE} />}
                </div>
                {r.body ? (
                  <Code of={readable(r.body)} lang="apicalypse" />
                ) : (
                  <p className="note">{EMPTY_BODY}</p>
                )}
              </Fragment>
            ))
          ) : (
            <>
              {t !== "kit" && (
                <div className="way-to beside">
                  <LinkTo to={TOKEN} />
                </div>
              )}
              <Code of={codeOf(t)} lang={t === "curl" ? "sh" : "ts"} />
            </>
          )}
        </div>
      ))}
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
