"use client";
import { createElement, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { told } from "@/lib/advice";
import type { Consts } from "@/lib/code";
import type { Note } from "@/lib/explain";
import { sizeIn } from "@/lib/images";
import {
  above,
  beside,
  fieldPath,
  findIn,
  foldLarge,
  foldRows,
  indexOf,
  type JsonLine,
  keepFolds,
  linesOf,
  rowId,
  sameRows,
  sizeOf,
  widest,
} from "@/lib/json-lines";
import { usePhone } from "@/lib/phone";
import type { FieldInfo } from "@/lib/query";
import { inCode } from "@/lib/singular";
import { count } from "@/lib/summary";
import { constants, labelKey, type RefRow, refTables, rowLabel, schema } from "@/lib/tables";
import { Ahead, Cover } from "./cover";
import { Drawn } from "./drawn";
import { Chevron } from "./icons";
import { Snippet } from "./snippet";
import { useQ } from "./store";
import { useTip } from "./tip";

// A guide's answers can come from several tables: their dates are told by name.
const DATE = /(_date|_at|^date|^start_time|^end_time)$/;
const fmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});
const fmtDay = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** The day of a Unix time: "17 May 2015", with the hour when it has one. */
const day = (v: number) => {
  const d = new Date(v * 1000);
  return v % 86400 === 0 ? fmtDay.format(d) : `${fmt.format(d).replace(" at ", ", ")} UTC`;
};

/**
 * The names of the reference tables' ids, with igdb-kit's enum value for each,
 * loaded once for the page: a guide has no query store.
 */
function useNames() {
  const [refs, setRefs] = useState<Record<string, RefRow[]> | null>(null);
  const [consts, setConsts] = useState<Consts | null>(null);
  useEffect(() => {
    refTables().then(setRefs);
    constants().then(setConsts);
  }, []);
  return (endpoint: string, id: number) => {
    const r = refs?.[endpoint]?.find((x) => x.id === id);
    if (!r) return null;
    const c = consts?.[endpoint];
    return { name: rowLabel(r), by: labelKey(r), constant: c?.keys[id] ? `${c.name}.${c.keys[id]}` : null };
  };
}

/** What the bar over an answer sets: the find box and the folds. */
export type JsonTools = {
  find?: string;
  /** Which of the matches of `find` is shown, counted from 0. */
  at?: number;
  /** Told how many places hold `find`, folded ones included. */
  onFound?: (n: number) => void;
  /** Raised by one at each click: odd folds every row, even goes back. */
  collapse?: number;
};

/** Lines drawn together: a block is drawn when it, or the one next to it, is on screen. */
const BLOCK = 60;
/** Up to this many lines everything is drawn, and a mouse selection takes it all. */
const WHOLE = 400;
/** Lines a phone shows of a long answer before the rest is asked for: about a screen. */
const FIRST = 24;

/**
 * The blocks of a long answer to draw: those on screen and one on each
 * side. The rest keeps its height as an empty box, so the scroll bar is the
 * answer's own.
 */
function useBlocks(box: React.RefObject<HTMLDivElement | null>, blocks: number, lines: JsonLine[]) {
  const [near, setNear] = useState<[number, number]>([0, 1]);
  // On a phone a long value takes several lines: a block drawn once keeps
  // the height it had, or the answer moved as it left the screen.
  // biome-ignore lint/correctness/useExhaustiveDependencies: other lines have other heights
  const tall = useMemo(() => new Map<number, number>(), [lines]);
  const [height, setHeight] = useState(20.8);
  useEffect(() => {
    const root = box.current;
    if (!root || !blocks) return;
    const on = new Set<number>();
    const io = new IntersectionObserver((seen) => {
      for (const e of seen) {
        const i = Number((e.target as HTMLElement).dataset.block);
        if (e.isIntersecting) on.add(i);
        else on.delete(i);
      }
      if (!on.size) return;
      const from = Math.min(...on) - 1;
      const to = Math.max(...on) + 1;
      setNear((n) => (n[0] === from && n[1] === to ? n : [from, to]));
    });
    for (const el of root.querySelectorAll("[data-block]")) io.observe(el);
    return () => io.disconnect();
  }, [box, blocks]);
  // The first line is a bracket: the height of a line that does not wrap.
  useLayoutEffect(() => {
    const h = blocks ? box.current?.querySelector(".ln")?.getBoundingClientRect().height : 0;
    if (!h) return;
    setHeight((x) => (Math.abs(x - h) > 0.01 ? h : x));
    for (const el of box.current?.querySelectorAll<HTMLElement>("[data-block]") ?? [])
      if (el.childElementCount) tall.set(Number(el.dataset.block), el.getBoundingClientRect().height);
  });
  return { near, height, tall };
}

/** An id of the answer chosen by the reader: where it is, the link that holds it, and all its ids. */
export type LinkAt = {
  at: Element;
  path: string;
  /** The link as select writes it: "cover.image_type". */
  field: string;
  /** The table it leads to, and the link of its own table: "covers.image_type". */
  endpoint: string;
  via: string;
  ids: number[];
  id: number | null;
};

type Explain = (endpoint: string | undefined, field: string, v: unknown) => Note | null;

/** Where the reader was in an answer asked again: a line and how far down the window it stood. */
export type Place = {
  line: string;
  top: number /** The link just completed: opened. */;
  path: string | null;
};

/** The line of the link being completed if it is on screen, else the first one that is. */
export function placeIn(panel: Element | null, path: string | null): Place | null {
  const box = panel?.querySelector(".json");
  if (!box) return null;
  const r = box.getBoundingClientRect();
  // Under the top bar, and inside the answer when it scrolls on its own.
  const [from, to] = [Math.max(r.top, 56), Math.min(r.bottom, window.innerHeight)];
  const seen = [...box.querySelectorAll<HTMLElement>(".ln[data-p]")]
    .map((el) => ({ line: el.dataset.p as string, top: el.getBoundingClientRect().top }))
    .filter((l) => l.top >= from - 1 && l.top < to);
  const at = seen.find((l) => l.line === path) ?? seen[0];
  return at ? { ...at, path } : null;
}

/** Puts the reader's line back where it stood in the window, or at the edge of an answer that moved past it. */
function hold(root: HTMLElement, place: Place) {
  const line = [...root.querySelectorAll<HTMLElement>(".ln")].find((l) => l.dataset.p === place.line);
  if (!line) return;
  const own = root.scrollHeight > root.clientHeight + 1;
  const r = root.getBoundingClientRect();
  const to = own ? Math.min(Math.max(place.top, r.top + 4), r.bottom - 28) : place.top;
  const off = line.getBoundingClientRect().top - to;
  if (Math.abs(off) < 1) return;
  const was = root.scrollTop;
  root.scrollTop += off;
  const left = off - (root.scrollTop - was);
  if (!own && Math.abs(left) >= 1) window.scrollBy({ top: left, behavior: "instant" });
}
/** Again on the next frames, as what is above the line is drawn: long values and long code wrap. */
function holdFor(frames: number, root: HTMLElement, place: Place) {
  let frame = 0;
  let n = 0;
  const next = () => {
    hold(root, place);
    if (++n < frames) frame = requestAnimationFrame(next);
  };
  next();
  return () => cancelAnimationFrame(frame);
}

type JsonProps = JsonTools & {
  data: unknown;
  /** Opens the fields of a link shown as an id. Left out where the query is fixed, as in a guide. */
  onLink?: (link: LinkAt | null) => void;
  /** Where the reader was, when these are the rows of before with other fields. */
  place?: Place | null;
  /** The link being completed: its line says the answer is on its way. */
  waits?: string | null;
  /** The table the rows come from, for the fields' types; left out where they come from several. */
  endpoint?: string;
};

export function JsonView(props: JsonProps) {
  return (
    <Drawn data={props.data}>
      <JsonTree {...props} />
    </Drawn>
  );
}

function JsonTree({
  data,
  find = "",
  at = 0,
  onFound,
  collapse = 0,
  endpoint,
  onLink,
  place = null,
  waits = null,
}: JsonProps) {
  const label = useNames();
  const [all, setAll] = useState<Record<string, FieldInfo[]> | null>(null);
  // Folded before the first line is drawn, not after: a franchise's every
  // game drew 350,000 elements, then folded them, and the page froze for
  // the time in between.
  const [folds, setFolds] = useState(() => ({ data, collapse, shut: foldLarge(data), kept: false }));
  let { shut, kept } = folds;
  if (folds.data !== data || folds.collapse !== collapse) {
    // The same rows with one more field: what the reader opened stays open.
    // Every fold was set anew, and the line they had touched was gone (23/12).
    kept = folds.data !== data && sameRows(folds.data, data);
    // Used at once: the lines below are made from these folds, not from the
    // ones of the answer before, which fit none of its paths.
    if (kept) {
      shut = keepFolds(folds.data, folds.shut, data);
      if (place?.path) for (const p of [...above(place.path), place.path]) shut.delete(p);
    } else shut = folds.data === data && collapse % 2 ? foldRows(data) : foldLarge(data);
    setFolds({ data, collapse, shut, kept });
  }
  const toggle = (path: string) =>
    setFolds((f) => {
      const next = new Set(f.shut);
      if (!next.delete(path)) next.add(path);
      return { ...f, shut: next };
    });
  const { hov, el, close } = useTip();
  // The image opens beside its value, so width, height and url stay in view.
  const side = useTip("right");
  const box = useRef<HTMLDivElement>(null);
  const [explain, setExplain] = useState<Explain | null>(null);
  useEffect(() => {
    schema().then(setAll);
    import("@/lib/explain").then((m) => setExplain(() => m.explain));
  }, []);
  const field = useCallback(
    (ep: string | undefined, key: string) => (ep ? all?.[ep]?.find((f) => f.name === key) : undefined),
    [all],
  );
  const finding = find !== "";
  const index = useMemo(() => (finding ? indexOf(data) : []), [data, finding]);
  const found = useMemo(() => findIn(index, find), [index, find]);
  const here = found.length ? (found[at % found.length] as string) : null;
  // The match shown is opened, with what holds it; the other folds stay.
  const openFor = useMemo(() => new Set(here ? above(here) : []), [here]);
  useEffect(() => onFound?.(found.length), [found.length, onFound]);

  const lines = useMemo(
    () =>
      linesOf(
        data,
        (p) => shut.has(p) && !openFor.has(p),
        endpoint,
        (ep, key) => field(ep, key)?.endpoint,
      ),
    [data, shut, openFor, endpoint, field],
  );
  // On a phone the answer is part of the page: a box that scrolls inside it
  // caught the finger, and held the page still until its own end. A long
  // one stops after a screen, and the rest is one tap away.
  const phone = usePhone();
  const [whole, setWhole] = useState(false);
  const [drawnFor, setDrawnFor] = useState(data);
  if (drawnFor !== data) {
    setDrawnFor(data);
    if (!kept) setWhole(false);
  }
  const cuts = phone && lines.length > FIRST * 1.5;
  const cut = cuts && !whole && !finding;
  const long = !cut && lines.length > WHOLE;
  const blocks = long ? Math.ceil(lines.length / BLOCK) : 0;
  const { near, height, tall } = useBlocks(box, blocks, lines);
  const width = useMemo(() => (long ? `${widest(lines) + 4}ch` : undefined), [lines, long]);
  // The line to draw wherever it stands: the match shown, or the one the
  // reader was on. A member of a short list is on its list's line.
  const target = here ?? place?.line ?? null;
  const isTarget = useCallback(
    (l: JsonLine) =>
      target !== null &&
      l.kind !== "close" &&
      (l.path === target || (l.kind === "list" && target.startsWith(`${l.path}.`))),
    [target],
  );
  const hereAt = useMemo(() => (target ? lines.findIndex(isTarget) : -1), [lines, target, isTarget]);
  useEffect(() => {
    const line = here && box.current?.querySelector("[data-here]");
    if (!line || !box.current) return;
    // The answer scrolls to it; the page moves only if the line is off the screen.
    // On a phone the page itself does, with the bar and the panel's head over its top.
    const own = box.current.scrollHeight > box.current.clientHeight + 1;
    if (own) {
      const [r, b] = [line.getBoundingClientRect(), box.current.getBoundingClientRect()];
      box.current.scrollTop += r.top - b.top - (box.current.clientHeight - r.height) / 2;
    }
    line.scrollIntoView({ block: own ? "nearest" : "center" });
  }, [here]);
  // The rows of before, with more in them: the line the reader was on stays
  // where it was in the window. Other rows start from their first.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once for each answer
  useLayoutEffect(() => {
    const root = box.current;
    if (!root) return;
    if (!kept) {
      root.scrollTop = 0;
      return;
    }
    if (place) return holdFor(5, root, place);
  }, [data]);

  // The field asked for makes the code above longer, and pushes the answer
  // down before the new one is there: the line stays under the pointer.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as the run starts
  useLayoutEffect(() => {
    if (waits && place && box.current) return holdFor(12, box.current, place);
  }, [waits]);

  const mark = (t: string) => {
    if (!find) return t;
    const i = t.toLowerCase().indexOf(find.toLowerCase());
    if (i < 0) return t;
    return (
      <>
        {t.slice(0, i)}
        <mark>{t.slice(i, i + find.length)}</mark>
        {t.slice(i + find.length)}
      </>
    );
  };

  /** A value underlined because its bubble says more; an id is underlined as a link, and opens its card. */
  const explained = (key: string, text: React.ReactNode, bubble: React.ReactNode, link?: () => void) => {
    const props = hov(bubble, false);
    if (!link)
      return (
        <span key={key} className="hv" {...props} tabIndex={-1}>
          {text}
        </span>
      );
    return (
      <button key={key} type="button" className="hv hv-link" {...props} tabIndex={-1} onClick={link}>
        {text}
      </button>
    );
  };
  const openLink = (path: string, via: string, endpoint: string, ids: number[], id: number | null) => {
    const at = document.activeElement;
    close();
    if (at) onLink?.({ at, path, field: fieldPath(path), via, endpoint, ids, id });
  };

  const scalar = (v: unknown, at: JsonLine["field"], path: string, list?: number[]) => {
    const f = at ? field(at.endpoint, at.key) : undefined;
    const note = at ? explain?.(at.endpoint, at.key, v) : null;
    const said = note && (
      <>
        <b>{note.title}</b>
        {note.text && <span className="block">{note.text}</span>}
        {note.code && <Snippet of={[note.code]} />}
      </>
    );
    if (typeof v === "string") {
      const s = <span className="t-s">{mark(JSON.stringify(v))}</span>;
      if (at?.key === "image_id") {
        const size = sizeIn(beside(data, path));
        return (
          <span
            className="hv"
            {...side.hov(<Cover id={v} table={at.endpoint} size={size} />, false)}
            tabIndex={-1}
          >
            {s}
            {!size && <Ahead id={v} table={at.endpoint} />}
          </span>
        );
      }
      return said ? explained(path, s, said) : s;
    }
    if (typeof v !== "number") return <span className="t-k">{mark(String(v))}</span>;
    const n = <span className="t-n">{mark(String(v))}</span>;
    if (f?.endpoint) {
      // Only the reference tables are loaded with names (lib/tables).
      const row = label(f.endpoint, v);
      if (!row && !onLink) return n;
      const link = fieldPath(path);
      const own = f.endpoint === endpoint && link.includes(".") && rowId(data, path) === v;
      // In a bubble, not written after the number: JSON has no comments, and
      // an answer shown is the answer sent (settled on 23/12).
      const what = (
        <>
          <b>{row?.name ?? (own ? "This row itself" : <span className="mono">{f.endpoint}</span>)}</b>
        </>
      );
      const code: [string, string][] = [];
      if (row?.constant) code.push(["igdb-kit", row.constant]);
      // In a guide nothing is clicked: the field to select is written.
      if (!onLink) code.push([row?.constant ? "" : "igdb-kit", `.select("${link}.${row?.by}")`]);
      return explained(
        path,
        n,
        <>
          {what}
          {onLink && (
            <span className="block">
              {own
                ? `Linked back from ${link.split(".").at(-2)}`
                : row
                  ? "Click to add its name"
                  : "Click to see it"}
            </span>
          )}
          {code.length > 0 && <Snippet of={code} />}
        </>,
        // The list holds the link, not its member: "$.0.genres" for "$.0.genres.1".
        // A row that links back to itself has nothing to open.
        onLink && !own
          ? () =>
              openLink(
                path.replace(/\.\d+$/, ""),
                `${at?.endpoint}.${at?.key}`,
                f.endpoint as string,
                list ?? [v],
                v,
              )
          : undefined,
      );
    }
    if (f ? f.type === "timestamp" : DATE.test(at?.key ?? "") && v > 100000000)
      return explained(
        path,
        n,
        <>
          <b>{day(v)}</b>
          <Snippet of={[["igdb-kit", `toDate(${inCode(at?.endpoint, at?.key ?? "")})`]]} />
        </>,
      );
    return said ? explained(path, n, said) : n;
  };

  const name = (l: JsonLine) => {
    if (l.key === null || l.kind === "close") return null;
    const word = <span className="t-key">{mark(JSON.stringify(l.key))}</span>;
    const colon = <span className="t-p">: </span>;
    const k = (
      <>
        {word}
        {colon}
      </>
    );
    const f = field(l.endpoint, l.key);
    // The name opens the same card as its ids: under a finger, "5" is 8 px
    // wide, and a folded list has no id to touch.
    const ids =
      typeof l.value === "number"
        ? [l.value]
        : Array.isArray(l.value) && l.value.every((x) => typeof x === "number")
          ? (l.value as number[])
          : [];
    const itself =
      f?.endpoint === endpoint && fieldPath(l.path).includes(".") && rowId(data, l.path) === l.value;
    const link = onLink && f?.endpoint && ids.length > 0 && !itself;
    if (link)
      return (
        <>
          {explained(
            "key",
            word,
            <>
              <b>{l.key}</b> {f.array ? "array of " : ""}
              {f.endpoint}
              <br />
              {told(f.description, f.advice)}
            </>,
            () => openLink(l.path, `${l.endpoint}.${l.key}`, f.endpoint as string, ids, null),
          )}
          {colon}
        </>
      );
    if (!f?.description) return k;
    return (
      // The field's description is in the Fields card too: no Tab stop on
      // every key, which put 55 of them between Try it and the rest.
      <span
        {...hov(
          <>
            <b>{l.key}</b> {f.type === "relation" ? `${f.array ? "array of " : ""}${f.endpoint}` : f.type}
            <br />
            {told(f.description, f.advice)}
          </>,
          false,
        )}
      >
        {k}
      </span>
    );
  };

  const draw = (l: JsonLine, i: number) => {
    const arr = Array.isArray(l.value);
    const comma = l.last ? "" : ",";
    const [start, end] = arr ? ["[", "]"] : ["{", "}"];
    const size = l.kind === "shut" ? sizeOf(l.value as object) : 0;
    const unit = arr ? "item" : "key";
    const folds = l.kind === "open" || l.kind === "shut";
    return (
      <div
        className="ln"
        key={l.kind === "close" ? `${l.path})` : l.path}
        data-p={l.kind === "close" ? undefined : l.path}
        data-wait={waits !== null && l.path === waits && l.kind !== "close" ? "" : undefined}
        data-here={isTarget(l) ? "" : undefined}
        style={{ "--in": l.depth } as React.CSSProperties}
      >
        {folds ? (
          <button
            type="button"
            className="fold"
            tabIndex={i ? -1 : 0}
            onClick={() => toggle(l.path)}
            aria-label={l.kind === "open" ? "Collapse" : "Expand"}
            aria-expanded={l.kind === "open"}
          >
            <Chevron open={l.kind === "open"} />
          </button>
        ) : (
          <span className="fold" />
        )}
        {/* One run of text, its indent included: a part selected by hand
            pastes as the JSON it is. */}
        <span>
          {"  ".repeat(l.depth)}
          {name(l)}
          {l.kind === "value" ? (
            <>
              {scalar(l.value, l.field, l.path)}
              <span className="t-p">{comma}</span>
            </>
          ) : l.kind === "list" ? (
            <>
              <span className="t-p">[</span>
              {(l.value as number[]).map((x, n) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: the members of an answer never move
                <span key={n}>
                  {n > 0 && <span className="t-p">, </span>}
                  {scalar(x, l.field, `${l.path}.${n}`, l.value as number[])}
                </span>
              ))}
              <span className="t-p">]{comma}</span>
            </>
          ) : (
            <span className="t-p">
              {l.kind === "open"
                ? start
                : l.kind === "close"
                  ? `${end}${comma}`
                  : l.kind === "empty"
                    ? `${start}${end}${comma}`
                    : `${start} … ${end}${comma}`}
            </span>
          )}
          {l.kind === "shut" && (
            <span className="note">
              {" "}
              {size} {size === 1 ? unit : `${unit}s`}
            </span>
          )}
        </span>
      </div>
    );
  };

  // One Tab stop for the answer, as in a tree: the arrows go from fold to
  // fold, through the images, whose bubble shows them.
  const step = (e: React.KeyboardEvent) => {
    const d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    const stops = [...(box.current?.querySelectorAll<HTMLElement>("button.fold, .hv") ?? [])];
    const i = stops.indexOf(e.target as HTMLElement);
    if (!d || i < 0) return;
    e.preventDefault();
    stops[i + d]?.focus();
  };
  return (
    <>
      {/* Before what they explain: after it, Tab met the bubble's own guard
          and the focus went back to the top of the page. */}
      {el}
      {side.el}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the arrows move between the fold buttons inside */}
      <div
        className="json mono"
        onScroll={() => {
          close();
          onLink?.(null);
        }}
        onKeyDown={step}
        ref={box}
      >
        {long
          ? Array.from({ length: blocks }, (_, b) => {
              const from = b * BLOCK;
              const part = lines.slice(from, from + BLOCK);
              const on = (b >= near[0] && b <= near[1]) || (hereAt >= from && hereAt < from + BLOCK);
              return (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: a block is its place in the answer
                  key={b}
                  data-block={b}
                  style={
                    {
                      "--w": width,
                      height: on ? undefined : (tall.get(b) ?? part.length * height),
                    } as React.CSSProperties
                  }
                >
                  {on && part.map((l, i) => draw(l, from + i))}
                </div>
              );
            })
          : (cut ? lines.slice(0, FIRST) : lines).map(draw)}
      </div>
      {cuts && !finding && (
        <button
          type="button"
          className="json-more"
          onClick={() => {
            // Folded back from its end, the answer left the reader far below it.
            if (!cut) box.current?.closest(".panel, .cb-out")?.scrollIntoView({ block: "start" });
            setWhole(cut);
          }}
        >
          {cut ? `Show all ${count(lines.length)} lines` : "Show less"}
        </button>
      )}
    </>
  );
}

/**
 * The type of an answer, from the fields chosen, with no request. In the raw
 * view it is the shape of IGDB's JSON, the same rows without count()'s or
 * first()'s own return.
 */
export function TypeView({
  endpoint,
  raw = false,
  children,
}: {
  endpoint: string;
  raw?: boolean;
  /** What the foot offers beside the return type: the run, before there is one. */
  children?: React.ReactNode;
}) {
  const { s } = useQ();
  const { hov, el, close } = useTip();
  const [all, setAll] = useState<Record<string, FieldInfo[]> | null>(null);
  const [failed, setFailed] = useState(false);
  const phone = usePhone();
  const [whole, setWhole] = useState(false);
  useEffect(() => {
    schema()
      .then((x) => (x ? setAll(x) : setFailed(true)))
      .catch(() => setFailed(true));
  }, []);
  if (failed) return <div className="empty">The schema did not load. Reload the page to see the type.</div>;
  if (!all) return <div className="json sk-lines" role="status" aria-label="Loading the schema" />;
  type Tree = Map<string, Tree>;
  const tree: Tree = new Map();
  for (const p of s.select) {
    let t = tree;
    for (const part of p.split(".")) {
      const next: Tree = t.get(part) ?? new Map();
      t.set(part, next);
      t = next;
    }
  }
  const ts = (f: FieldInfo) => (f.type === "string" ? "string" : f.type === "boolean" ? "boolean" : "number");
  const lines: React.ReactNode[] = [];
  const pun = (t: string) => <span className="t-p">{t}</span>;
  const line = (depth: number, ...parts: React.ReactNode[]) =>
    lines.push(
      <div className="ln" key={lines.length} style={{ "--in": depth } as React.CSSProperties}>
        <span className="fold" />
        {createElement("span", null, "  ".repeat(depth), ...parts)}
      </div>,
    );
  // The description of each field opens on its name, as in the JSON view,
  // so that a line stays as short as the type it shows.
  const key = (f: FieldInfo, opt: string) => (
    <span
      className={f.description ? "hv-k" : undefined}
      {...(f.description
        ? hov(
            <>
              <b>{f.name}</b> {f.type === "relation" ? `${f.array ? "array of " : ""}${f.endpoint}` : f.type}
              <br />
              {told(f.description, f.advice)}
            </>,
            false,
          )
        : {})}
    >
      <span className="t-key">{f.name}</span>
      {pun(`${opt}: `)}
    </span>
  );
  const walk = (t: Tree, ep: string, depth: number) => {
    const keys = t.has("*") ? (all[ep] ?? []).map((f) => f.name) : [...t.keys()];
    // IGDB sends the id of every row, those of a relation too: igdb-kit types it without a question.
    for (const k of ["id", ...keys.filter((x) => x !== "id")]) {
      const f = all[ep]?.find((x) => x.name === k);
      if (!f) continue;
      const sub = t.get(k);
      const opt = k === "id" ? "" : "?";
      if (f.endpoint && sub?.size) {
        line(depth, key(f, opt), pun("{"));
        walk(sub, f.endpoint, depth + 1);
        line(depth, pun(`}${f.array ? "[]" : ""};`));
      } else
        line(
          depth,
          key(f, opt),
          <span className="t-ty">{f.endpoint ? "number" : ts(f)}</span>,
          pun(`${f.array ? "[]" : ""};`),
        );
    }
  };
  line(0, <span className="t-kw">type </span>, <span className="t-ty">Row</span>, pun(" = {"));
  walk(tree, endpoint, 1);
  line(0, pun("};"));
  const shape =
    s.returns === "count"
      ? raw
        ? "{ count: number }"
        : "number"
      : raw
        ? "Row[]"
        : s.returns === "first"
          ? "Row | null"
          : s.returns === "total"
            ? "{ data: Row[]; total: number; offset: number; limit: number; hasMore: boolean }"
            : "Row[]";
  const cuts = phone && lines.length > FIRST * 1.5;
  return (
    <>
      {el}
      <div className="json mono" onScroll={close}>
        {cuts && !whole ? lines.slice(0, FIRST) : lines}
      </div>
      {cuts && (
        <button type="button" className="json-more" onClick={() => setWhole(!whole)}>
          {whole ? "Show less" : `Show all ${count(lines.length)} lines`}
        </button>
      )}
      <div className="panel-foot resp-foot type-foot">
        <span className="note">
          Returns <code>{shape}</code>
        </span>
        <span className="push" />
        {children}
      </div>
    </>
  );
}
