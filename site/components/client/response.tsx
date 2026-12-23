"use client";
import { useMemo, useRef, useState } from "react";
import { absent, emptyReason, rowsSummary } from "@/lib/answer";
import { openKeyMenu } from "@/lib/creds";
import { KEY_REFUSED } from "@/lib/relay";
import { requests } from "@/lib/summary";
import { AnswerFoot } from "./answer-foot";
import { useLinkCard } from "./answer-link";
import { KitErrorView, Missing, Skeleton } from "./answer-states";
import { useTools } from "./answer-tools";
import { Lighter, useWeight } from "./heavy";
import { Braces, Play } from "./icons";
import { JsonView } from "./json";
import { useRun } from "./run";
import { Seg } from "./seg";
import { SentList } from "./sent";
import { useQ } from "./store";
import { useTip } from "./tip";
import { TypeView } from "./type-view";

export function ResponsePanel() {
  const { s, set, field, run: again, busy, src: shape, setSrc, blocked } = useQ();
  const panel = useRef<HTMLElement>(null);
  const { hov, el } = useTip();
  const [view, setView] = useState<"json" | "type">("json");
  // The request whose answer the raw view shows, when igdb-kit sent several.
  const [open, setOpen] = useState<number | null>(null);
  const { res, at, failed, heavy, waits, place, hold } = useRun(panel, (r) => {
    setOpen(r.sent.length - 1);
    setView("json");
  });
  const weight = useWeight(heavy);
  const link = useLinkCard(hold);

  // One run holds both views: what igdb-kit returned, and what IGDB answered
  // to each request igdb-kit sent, as a list when there were several.
  const raw = shape === "raw";
  const sent = res?.sent ?? [];
  const many = raw && sent.length > 1;
  const kitErr = raw ? undefined : res?.kitError;
  const shown = raw ? (sent[many ? (open ?? -1) : 0]?.data ?? null) : (res?.data ?? null);
  const tools = useTools(shown, hov);
  const missing = useMemo(
    () => (res && !res.kitError && at.returns !== "count" ? absent(at, res.data, field) : []),
    [res, at, field],
  );
  // How the shown answer went: igdb-kit's error in its view, the last
  // request's status in the raw one (403 for a table of a paid tier).
  const status = raw ? (sent.at(-1)?.status ?? 200) : kitErr ? (kitErr.status ?? 400) : 200;
  // The answer stays on screen while the query runs again: emptied for the
  // 200 ms IGDB takes, the page jumps and the reader loses their place.
  const filling = busy && res !== null && !res.kitError;
  const ready = (!busy || filling) && !failed && res !== null;
  const stale = res !== null && JSON.stringify(s) !== JSON.stringify(at);
  const empty = ready && !res.kitError && res.count === 0;
  const hasJson = ready && view === "json" && !kitErr && (!raw || sent.length > 0);
  // The rows, then the requests, in the same order under both views.
  const rows = res && !res.kitError ? rowsSummary(at, res) : "";
  const calls = kitErr?.before ? "0 requests" : requests(res?.trace ?? [], sent.length);
  const said = [rows, calls].filter(Boolean);

  return (
    <section
      className="panel"
      aria-label="Response"
      ref={panel}
      data-filling={filling && !waits ? "" : undefined}
    >
      {/* First, so that Tab from a button with a bubble never meets it. */}
      {el}
      {/* One row at every width: the view, what went wrong if anything did, the tools of the answer. */}
      <div className="panel-head resp-head">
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
              ? `Failed: ${failed}`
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
            aria-pressed={view === "type"}
            aria-label="The type igdb-kit returns"
            {...hov(view === "type" ? "Back to the JSON" : "The TypeScript type igdb-kit returns", false)}
            onClick={() => setView(view === "type" ? "json" : "type")}
          >
            <Braces />
          </button>
        )}
      </div>
      {view === "type" || (!res && !busy && !failed) ? (
        <TypeView endpoint={s.endpoint} raw={raw}>
          {!res && (
            <button
              type="button"
              className="btn sm"
              aria-disabled={Boolean(blocked) || busy}
              onClick={() => !blocked && !busy && again()}
            >
              <Play /> Try it
            </button>
          )}
        </TypeView>
      ) : busy && !filling ? (
        <Skeleton />
      ) : failed ? (
        <div className="empty">
          {failed}
          <div className="retry">
            {heavy && <Lighter weight={weight} run />}
            <button type="button" className="btn sm" onClick={failed === KEY_REFUSED ? openKeyMenu : again}>
              {failed === KEY_REFUSED ? "Change key" : "Retry"}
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
            <SentList sent={sent} bodies={false} open={open} onOpen={setOpen} json={tools.json} />
          ) : (
            <JsonView
              data={shown}
              {...tools.json}
              endpoint={at.endpoint}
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
      {ready && view === "json" && (
        <AnswerFoot res={res} at={at} raw={raw} shown={shown} said={said} stale={stale} hov={hov} />
      )}
    </section>
  );
}
