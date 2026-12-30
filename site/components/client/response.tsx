"use client";
import { useMemo, useRef, useState } from "react";
import { absent, emptyReason, rowsSummary } from "@/lib/answer";
import { opensOn, requests } from "@/lib/summary";
import { AnswerFoot } from "./answer-foot";
import { useLinkCard } from "./answer-link";
import { KeyOffer, KitErrorView, Missing, Skeleton } from "./answer-states";
import { useTools } from "./answer-tools";
import { Lighter, useWeight } from "./heavy";
import { Braces, Play } from "./icons";
import { JsonView } from "./json";
import { useRun } from "./run";
import { SentList } from "./sent";
import { useQ } from "./store";
import { useTip } from "./tip";
import { TypeView } from "./type-view";

export function ResponsePanel() {
  const { s, set, field, run: again, busy, tab, blocked } = useQ();
  const panel = useRef<HTMLElement>(null);
  const { hov, el } = useTip();
  const [view, setView] = useState<"json" | "type">("json");
  // The request whose answer the raw view shows, when igdb-kit sent several.
  const [open, setOpen] = useState<number | null>(null);
  const { res, at, failed, waits, place, hold } = useRun(panel, (r) => {
    setOpen(opensOn(r.sent, Boolean(r.kitError)));
    setView("json");
  });
  const heavy = failed?.offer === "lighter";
  const weight = useWeight(heavy);
  const link = useLinkCard(hold);

  // One run holds both answers, and the tab of the code says which is shown:
  // what igdb-kit returned, or what IGDB answered to each request igdb-kit
  // sent, as a list when there were several.
  const raw = tab !== "kit";
  const typed = view === "type" && !raw;
  const sent = res?.sent ?? [];
  const many = raw && sent.length > 1;
  const kitErr = raw ? undefined : res?.kitError;
  const shown = raw ? (sent[many ? (open ?? -1) : 0]?.data ?? null) : (res?.data ?? null);
  const tools = useTools(shown, hov);
  const missing = useMemo(
    () => (res && !res.kitError && at.returns !== "count" ? absent(at, res.data, field) : []),
    [res, at, field],
  );
  // How the shown answer went: igdb-kit's error in its view, the status of
  // the request that says it in the raw one (403 for a table of a paid tier).
  const told = sent[opensOn(sent, Boolean(res?.kitError))];
  const status = raw ? (told?.status ?? 200) : kitErr ? (kitErr.status ?? 400) : 200;
  // The answer stays on screen while the query runs again: emptied for the
  // 200 ms IGDB takes, the page jumps and the reader loses their place.
  const filling = busy && res !== null && !res.kitError;
  const ready = (!busy || filling) && !failed && res !== null;
  const stale = res !== null && JSON.stringify(s) !== JSON.stringify(at);
  const empty = ready && !res.kitError && res.count === 0;
  const hasJson = ready && !typed && !kitErr && (!raw || sent.length > 0);
  // The rows, then the requests, in the same order under both views.
  const rows = res && !res.kitError ? rowsSummary(at, res) : "";
  const calls = kitErr?.before ? "0 requests" : requests(res?.trace ?? [], sent.length);
  const said = [rows, calls].filter(Boolean);

  return (
    <section
      className="panel"
      aria-label="Answer"
      ref={panel}
      data-filling={filling && !waits ? "" : undefined}
    >
      {/* First, so that Tab from a button with a bubble never meets it. */}
      {el}
      {/* One row at every width: whose answer it is, what went wrong if anything did, its tools. */}
      <div className="panel-head resp-head">
        {/* The styles show the one of the tab chosen, from the first paint. */}
        <span className="panel-of of-kit">igdb-kit's answer</span>
        <span className="panel-of of-raw">IGDB's answer</span>
        {busy ? (
          <span className="note" data-again={filling ? "" : undefined}>
            Running
          </span>
        ) : failed ? (
          <span className="status">Failed</span>
        ) : res && status >= 400 ? (
          <span className="status" {...hov(raw ? "Refused by IGDB" : (kitErr?.name ?? "Error"), false)}>
            {raw ? status : "Error"}
          </span>
        ) : null}
        {/* Read out by a screen reader when a run ends: the answer or the error. */}
        <span className="sr" aria-live="polite">
          {busy
            ? "Running"
            : failed
              ? `Failed: ${failed.message}`
              : kitErr
                ? `${kitErr.name}: ${kitErr.message}`
                : res
                  ? `Answered: ${said.join(", ")}`
                  : ""}
        </span>
        {stale && !busy && !failed && (
          <button
            type="button"
            className="link-btn stale-btn"
            {...hov("The query changed since this answer", false)}
            onClick={again}
          >
            Run again
          </button>
        )}
        <span className="push" />
        {hasJson && tools.buttons}
        {!raw && ready && (
          <button
            type="button"
            className="icon-btn"
            aria-pressed={typed}
            aria-label="The type igdb-kit returns"
            {...hov(typed ? "Back to the JSON" : "The TypeScript type igdb-kit returns", false)}
            onClick={() => setView(typed ? "json" : "type")}
          >
            <Braces />
          </button>
        )}
      </div>
      {typed || (!res && !busy && !failed) ? (
        <TypeView raw={raw}>
          {!res && (
            <button type="button" className="btn sm" aria-disabled={Boolean(blocked)} onClick={again}>
              <Play /> Try it
            </button>
          )}
        </TypeView>
      ) : busy && !filling ? (
        <Skeleton />
      ) : failed ? (
        <div className="empty">
          {failed.message}
          <div className="retry">
            {heavy && <Lighter weight={weight} run />}
            {failed.offer === "key" && <KeyOffer />}
            <button type="button" className="btn sm" onClick={again}>
              Retry
            </button>
          </div>
        </div>
      ) : !res ? null : (
        <>
          {kitErr ? (
            <KitErrorView error={kitErr} />
          ) : raw && !sent.length ? (
            <div className="empty">Nothing was sent to IGDB.</div>
          ) : many ? (
            <SentList sent={sent} open={open} onOpen={setOpen} json={tools.json} />
          ) : (
            <JsonView
              data={shown}
              {...tools.json}
              endpoint={raw && status >= 400 ? undefined : at.endpoint}
              onLink={link.open}
              place={place}
              waits={filling ? waits : null}
            />
          )}
          {/* Both views show the answer itself ([], null), then why it is empty. */}
          {empty && <div className="empty">{emptyReason(at, res.total, field)}</div>}
          {missing.length > 0 && !empty && (
            <Missing
              of={missing}
              table={at.endpoint}
              rows={res.count}
              onUse={(from, to) => {
                // franchise.name gives way to franchises.name, in its place.
                const use = (p: string) =>
                  p === from || p.startsWith(`${from}.`) ? `${to}${p.slice(from.length)}` : p;
                set((q) => ({ ...q, select: [...new Set(q.select.map(use))] }));
                again();
              }}
            />
          )}
        </>
      )}
      {link.card}
      {ready && !typed && (
        <AnswerFoot res={res} at={at} raw={raw} shown={shown} said={said} stale={stale} hov={hov} />
      )}
    </section>
  );
}
