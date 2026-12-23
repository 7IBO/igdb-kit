"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { share } from "@/lib/advice";
import type { KitError, Result } from "@/lib/answer";
import { openKeyMenu } from "@/lib/creds";
import { type FieldInfo, searchNote } from "@/lib/query";
import { KEY_REFUSED, runLive, TooHeavy } from "@/lib/relay";
import { choose } from "@/lib/select";
import { count, plural, requests } from "@/lib/summary";
import { Breaks, Facts, Sheet } from "../breaks";
import { fieldMenu, linkCard } from "../ui/menu";
import { Popover, PopoverContent } from "../ui/popover";
import { callRows } from "./calls";
import { FieldMenu } from "./field-menu";
import { isHeavy, Lighter, useWeight } from "./heavy";
import { Braces, Check, Chevron, Copy, Find, Fold, Play } from "./icons";
import { JsonView } from "./json";
import { type Place, placeIn } from "./json-place";
import type { LinkAt } from "./json-value";
import { LinkCard } from "./link-card";
import { Seg } from "./seg";
import { SentList } from "./sent";
import { CLOSED_NOTE, useQ } from "./store";
import { useTip } from "./tip";
import { TypeView } from "./type-view";

type Query = ReturnType<typeof useQ>["s"];

// What the shown view is made of, in the foot's bubble: igdb-kit's value,
// then what IGDB sends for the same query. One line each, so that going
// from one tab to the other shows what changes.
const SHAPE: Record<Query["returns"], [kit: string, raw: string]> = {
  list: ["Row[]", "Row[]"],
  first: ["Row | null", "Row[], of one"],
  count: ["number", "{ count }"],
  total: ["{ data, total, hasMore, … }", "Row[]"],
};

/** Why an answer has no row: a page past the end is not a query without a match. */
function emptyReason(q: Query, total: number | null, field: ReturnType<typeof useQ>["field"]) {
  if (total && q.limit === 0) return `limit is 0. ${count(total)} match.`;
  if (total && q.offset >= total)
    return `Past the last row: ${count(total)} match, and offset is ${count(q.offset)}.`;
  return searchNote(q, field) ?? `No ${q.endpoint.replace(/_/g, " ")} match. Loosen a condition.`;
}

/** The rows of an answer in the foot's words: where they stand, and of how many. */
function rowsSummary(q: Query, res: Result) {
  if (q.returns === "count") return plural(res.total ?? 0, "match", "matches");
  if (q.returns === "first") return res.count ? "1 row" : "no row";
  if (!res.count) return "0 rows";
  const range = `${count(q.offset + 1)}–${count(q.offset + res.count)}`;
  return res.total === null ? range : `${range} of ${count(res.total)}`;
}

/**
 * IGDB leaves out a field a row has no value for, rather than sending null:
 * rows of one answer can differ, which reads as a bug unless said.
 */
function gapsOf(shown: unknown) {
  const inner = (shown as { data?: unknown } | null)?.data;
  const rows = (Array.isArray(shown) ? shown : Array.isArray(inner) ? inner : []) as Record<
    string,
    unknown
  >[];
  if (rows.length < 2 || typeof rows[0] !== "object") return null;
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r ?? {})))];
  const short = rows.filter((r) => keys.some((k) => !(k in (r ?? {}))));
  if (!short.length) return null;
  const missing = keys.filter((k) => short.some((r) => !(k in (r ?? {}))));
  return { of: missing, rows: short.length };
}

/**
 * The last answers, by table: coming back to a page with Back brought its
 * query and lost the answer it had. In memory only, five tables at most.
 */
const answers = new Map<string, { res: Result; at: Query }>();
const KEPT = 5;
const same = (q: Query) => JSON.stringify({ ...q, where: q.where.map(({ id: _id, ...c }) => c) });

/** Fields asked for that no row of the answer has, with what IGDB's counts say of them. */
function absent(q: Query, data: unknown, field: ReturnType<typeof useQ>["field"]) {
  const inner = (data as { data?: unknown } | null)?.data;
  const rows = Array.isArray(data) ? data : Array.isArray(inner) ? inner : data ? [data] : [];
  if (!rows.length || typeof rows[0] !== "object") return [];
  return [...new Set(q.select.map((p) => p.split(".")[0] as string))]
    .filter((n) => n !== "*" && n !== "id" && !rows.some((r) => n in (r as object)))
    .flatMap((n) => field(n) ?? []);
}

export function ResponsePanel() {
  const {
    s,
    set,
    fields,
    field,
    read,
    linked,
    ran,
    run: again,
    busy,
    setBusy,
    src: shape,
    setSrc,
    setLastRun,
    blocked,
  } = useQ();
  // Before Try it, the type the query returns, which follows the form: no
  // rows captured at build time, which read as an answer the visitor did not
  // ask for (settled on 23/12, Thibault can reopen it).
  const [res, setRes] = useState<Result | null>(null);
  // The query the answer on screen came from: once the query changes, the
  // panel says the answer is for the previous one.
  const [at, setAt] = useState<Query>(s);
  const [failed, setFailed] = useState<string | null>(null);
  const [heavy, setHeavy] = useState(false);
  const weight = useWeight(heavy);
  const [view, setView] = useState<"json" | "type">("json");
  const [find, setFind] = useState<string | null>(null);
  const [match, setMatch] = useState(0);
  const [found, setFound] = useState(0);
  const [collapse, setCollapse] = useState(0);
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const { hov, el } = useTip();

  // An id of the answer opens what it stands for, then the way to have it in
  // the answer: the query runs again with it, and the answer comes back at
  // the same place.
  const [link, setLink] = useState<(LinkAt & { select: string; choosing?: boolean }) | null>(null);
  const next = useRef<string | null>(null);
  const [waits, setWaits] = useState<string | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const panel = useRef<HTMLElement>(null);

  const sRef = useRef(s);
  sRef.current = s;
  const go = useCallback(
    (q: Query, opening = false) => {
      setBusy(true);
      setFailed(null);
      setHeavy(false);
      setWaits(next.current);
      // Stacked under the form, the answer came below the screen, and Try it
      // seemed to do nothing. An id completed in place stays where it is.
      if (!opening && !next.current && matchMedia("(max-width: 900px)").matches)
        panel.current?.scrollIntoView({
          block: "start",
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        });
      runLive(q)
        .then((r) => {
          setPlace(placeIn(panel.current, next.current));
          setRes(r);
          answers.delete(q.endpoint);
          answers.set(q.endpoint, { res: r, at: q });
          if (answers.size > KEPT) answers.delete(answers.keys().next().value as string);
          next.current = null;
          setLastRun({ for: JSON.stringify(q), sent: r.sent });
          setOpen(r.sent.length - 1);
          setView("json");
          setMatch(0);
          setAt(q);
        })
        .catch((e: Error) => {
          next.current = null;
          setRes(null);
          setFailed(e.message || "The request failed.");
          setHeavy(e instanceof TooHeavy);
        })
        .finally(() => setBusy(false));
    },
    [setBusy, setLastRun],
  );
  const asked = useRef(false);
  useEffect(() => {
    if (!ran) return;
    asked.current = true;
    go(sRef.current);
  }, [ran, go]);

  // Back on the page: the answer it had, when the query is still its own.
  // A link that holds a query was sent to show its answer, so it runs as the
  // page opens (his question, 23/12). Not when it cannot run, when the page
  // warns that it is heavy, or in a tab nobody looks at yet. A page opened on
  // its own query still waits for Try it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, for the query the page opens with
  useEffect(() => {
    if (!read || res) return;
    const kept = answers.get(s.endpoint);
    if (kept && same(kept.at) === same(s)) {
      setRes(kept.res);
      setAt(s);
      setOpen(kept.res.sent.length - 1);
      setLastRun({ for: JSON.stringify(s), sent: kept.res.sent });
      return;
    }
    if (!linked || blocked) return;
    let off = false;
    const start = () => {
      if (off || asked.current || document.visibilityState !== "visible") return;
      stop();
      go(sRef.current, true);
    };
    const stop = () => {
      off = true;
      document.removeEventListener("visibilitychange", start);
    };
    isHeavy(s).then((heavy) => {
      if (off || heavy) return;
      document.addEventListener("visibilitychange", start);
      start();
    });
    return stop;
  }, [read]);

  // One run holds both views: what igdb-kit returned, and what IGDB answered
  // to each request igdb-kit sent, as a list when there were several.
  const raw = shape === "raw";
  const sent = res?.sent ?? [];
  const many = raw && sent.length > 1;
  const kitErr = raw ? undefined : res?.kitError;
  const shown = raw ? (sent[many ? (open ?? -1) : 0]?.data ?? null) : (res?.data ?? null);
  const text = useMemo(() => (shown === null ? "" : JSON.stringify(shown, null, 2)), [shown]);
  const gaps = useMemo(() => gapsOf(shown), [shown]);
  const missing = useMemo(
    () => (res && !res.kitError && at.returns !== "count" ? absent(at, res.data, field) : []),
    [res, at, field],
  );
  // How the shown answer went: igdb-kit's error in its view, the last
  // request's status in the raw one (403 for a table of a paid tier).
  const status = raw ? (sent.at(-1)?.status ?? 200) : kitErr ? (kitErr.status ?? 400) : 200;
  const bad = status >= 400;
  // The answer stays on screen while the query runs again: emptied for the
  // 200 ms IGDB takes, the page jumped and the reader lost their place.
  const filling = busy && res !== null && !res.kitError;
  const ready = (!busy || filling) && !failed && res !== null;
  const stale = res !== null && JSON.stringify(s) !== JSON.stringify(at);
  const empty = ready && !res.kitError && res.count === 0;
  const paged = ready && !res.kitError && (at.returns === "list" || at.returns === "total") && res.count > 0;
  const total = res?.total ?? null;
  const lastPage =
    total !== null ? at.offset + (res?.count ?? 0) >= total : (res?.count ?? 0) < Math.max(1, at.limit);
  const hasJson = ready && view === "json" && !kitErr && (!raw || sent.length > 0);

  // The same foot under both views, in the same order: the rows, then the
  // requests. The time and size of each request are in its bubble.
  const calls = kitErr?.before ? "0 requests" : requests(res?.trace ?? [], sent.length);
  const rows = res && !res.kitError ? rowsSummary(at, res) : "";

  const openLink = (l: LinkAt | null) =>
    l ? setLink({ ...l, select: JSON.stringify(s.select) }) : link && closeLink();
  const closeLink = () => {
    if (link && link.select !== JSON.stringify(sRef.current.select)) {
      next.current = link.path;
      setPlace(placeIn(panel.current, link.path));
      again();
    }
    setLink(null);
  };
  const addLink = (choice: string | readonly string[]) => {
    next.current = link?.path ?? null;
    setPlace(placeIn(panel.current, next.current));
    set((q) => ({ ...q, select: choose(q.select, choice) }));
    setLink(null);
    again();
  };
  const page = (d: 1 | -1) => {
    set((q) => ({ ...q, offset: Math.max(0, at.offset + d * at.limit) }));
    again();
  };
  const copy = () =>
    navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => {});
  const closeFind = () => {
    setFind(null);
    setMatch(0);
  };

  const details = res && (
    <Sheet
      of={[
        [
          "Returns",
          <>
            <span className="mono">{SHAPE[at.returns][raw ? 1 : 0]}</span>
            {total !== null && (at.returns === "list" || raw) && at.returns !== "count" && (
              <small>{raw ? `total in the x-count header` : "withCount() adds the total"}</small>
            )}
          </>,
        ],
        ...callRows(res.trace),
        paged && [
          "Page",
          `${count(Math.floor(at.offset / at.limit) + 1)}${total !== null ? ` of ${count(Math.ceil(total / at.limit))}` : ""}`,
        ],
        paged && [
          "Sort",
          at.sort ? (
            <>
              <span className="mono">{at.sort.field}</span>{" "}
              {at.sort.dir === "asc" ? "ascending" : "descending"}
            </>
          ) : (
            "IGDB's order"
          ),
        ],
        gaps && [
          "Empty",
          <>
            <span className="mono">
              <Breaks>{`${gaps.of.slice(0, 3).join(", ")}${gaps.of.length > 3 ? ", …" : ""}`}</Breaks>
            </span>
            <small>left out by IGDB on {plural(gaps.rows, "row")}</small>
          </>,
        ],
      ]}
    />
  );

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
        ) : !res ? null : bad ? (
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
                  ? `Answered: ${[rows, calls].filter(Boolean).join(", ")}`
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
        {hasJson && (
          <>
            {find !== null ? (
              <span className="find-box">
                <input
                  // biome-ignore lint/a11y/noAutofocus: opened by the find button, to type at once
                  autoFocus
                  className="ctl sm find"
                  placeholder="Find in response"
                  aria-label="Find in response"
                  value={find}
                  onChange={(e) => {
                    setFind(e.target.value);
                    setMatch(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") closeFind();
                    else if (e.key === "Enter" && !e.ctrlKey && !e.metaKey && found)
                      setMatch((n) => (n + (e.shiftKey ? found - 1 : 1)) % found);
                  }}
                  onBlur={() => !find && closeFind()}
                />
                {find && (
                  <span className="note" role="status" {...hov("Enter: next. Shift Enter: previous", false)}>
                    {found ? `${count(match + 1)}/${count(found)}` : "none"}
                  </span>
                )}
              </span>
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
              className="icon-btn"
              aria-label={collapse % 2 ? "Expand" : "Collapse all"}
              {...hov(collapse % 2 ? "Expand" : "Collapse all", false)}
              onClick={() => setCollapse((n) => n + 1)}
            >
              <Fold open={collapse % 2 === 1} />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={copied ? "Copied" : "Copy the response"}
              {...hov(copied ? "Copied" : "Copy the response", false)}
              onClick={copy}
            >
              {copied ? <Check /> : <Copy />}
            </button>
          </>
        )}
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
            <SentList
              sent={sent}
              bodies={false}
              open={open}
              onOpen={(i) => {
                setOpen(i);
                setMatch(0);
              }}
              json={{ find: find ?? "", at: match, onFound: setFound, collapse }}
            />
          ) : (
            <JsonView
              data={shown}
              find={find ?? ""}
              at={match}
              onFound={setFound}
              collapse={collapse}
              endpoint={at.endpoint}
              onLink={openLink}
              place={place}
              waits={filling ? waits : null}
            />
          )}
          {/* Both views show the answer itself ([], null), then why it is empty. */}
          {empty && <div className="empty">{emptyReason(at, total, field)}</div>}
          {missing.length > 0 && !empty && (
            <Missing
              of={missing}
              table={at.endpoint}
              rows={res.count}
              onUse={(from, to) => {
                set((q) => ({
                  ...q,
                  // franchise.name gives way to franchises.name, in its place.
                  select: [
                    ...new Set(
                      q.select.map((p) =>
                        p === from || p.startsWith(`${from}.`) ? `${to}${p.slice(from.length)}` : p,
                      ),
                    ),
                  ],
                }));
                again();
              }}
            />
          )}
        </>
      )}
      <Popover open={link !== null} onOpenChange={(o) => !o && closeLink()}>
        <PopoverContent
          key={link?.choosing ? "fields" : "card"}
          anchor={link?.at}
          // On a word of the answer, not on a button of a form: centred, as the bubble of a hover is.
          align="center"
          title={link?.field.split(".").pop() ?? ""}
          done={link?.choosing ? "Done" : undefined}
          tall={link?.choosing}
          className={link?.choosing ? fieldMenu : linkCard}
        >
          {link &&
            (link.choosing ? (
              <FieldMenu
                start={link.field}
                endpoint={s.endpoint}
                fields={fields}
                taken={s.select}
                onClose={closeLink}
                onPick={(p) => set((q) => ({ ...q, select: choose(q.select, p) }))}
              />
            ) : (
              <LinkCard link={link} onAdd={addLink} onChoose={() => setLink({ ...link, choosing: true })} />
            ))}
        </PopoverContent>
      </Popover>
      {/* Under the answer, as a table says its rows: over it, the bar had no
          room left for them, and their text was cut at most widths. */}
      {ready && view === "json" && (
        <div className="panel-foot resp-foot">
          <span className="note sum" {...hov(details)}>
            <Facts of={[rows, calls].filter(Boolean)} />
          </span>
          <span className="push" />
          {paged && !stale && (
            <span className="pager flex flex-none gap-1.5">
              <button
                type="button"
                className="icon-btn"
                aria-label="Previous page"
                disabled={at.offset === 0}
                {...hov(
                  at.offset === 0
                    ? "This is the first page"
                    : `Rows ${count(Math.max(0, at.offset - at.limit) + 1)} and on`,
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
                  lastPage ? "This is the last page" : `Rows ${count(at.offset + at.limit + 1)} and on`,
                  false,
                )}
                onClick={() => page(1)}
              >
                <Chevron />
              </button>
            </span>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * A field asked for and in no row: IGDB leaves out what is empty, so nothing
 * in the answer says the field was right, only that few rows have it.
 */
function Missing({
  of,
  table,
  rows,
  onUse,
}: {
  of: FieldInfo[];
  table: string;
  rows: number;
  onUse: (from: string, to: string) => void;
}) {
  const better = of.find((f) => f.use);
  const f = better ?? (of[0] as FieldInfo);
  const names = of.slice(0, 3).map((x) => x.name);
  return (
    <div className="resp-miss">
      <p>
        {rows > 1 ? `None of these ${rows} rows has` : "This row has no"}{" "}
        <b className="mono">
          <Breaks>{names.join(", ")}</Breaks>
        </b>
        {of.length > 3 && ` and ${of.length - 3} more`}.
        {f.empty
          ? ` IGDB never fills ${of.length > 1 ? f.name : "it"}.`
          : better
            ? ` ${better.advice}`
            : f.filled &&
              of.length === 1 &&
              ` Filled on ${share(...f.filled)} of ${table.replace(/_/g, " ")}.`}
      </p>
      {better?.use && (
        <button type="button" className="btn sm" onClick={() => onUse(better.name, better.use as string)}>
          Use {better.use}
        </button>
      )}
    </div>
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
      {error.name === "TierError" && <p className="note">{CLOSED_NOTE}</p>}
      <p className="note">
        {error.before
          ? "Nothing was sent. Raw API shows IGDB's own answer to it."
          : "The requests sent are in Raw API."}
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
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed drawing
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
