"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  above,
  findIn,
  foldLarge,
  foldRows,
  indexOf,
  type JsonLine,
  linesOf,
  sizeOf,
  widest,
} from "@/lib/json-lines";
import { constants, labelKey, type RefRow, refTables, rowLabel, schema } from "@/lib/tables";
import { Chevron } from "./icons";

// IGDB's CDN serves every image by its id, with no key. Each table gets the
// size made for it, and the image keeps its own proportions: a 3:1 logo in
// a cover's 3:4 box came out stretched.
const SIZE: Record<string, string> = {
  covers: "t_cover_big",
  artworks: "t_screenshot_med",
  screenshots: "t_screenshot_med",
  company_logos: "t_logo_med",
  platform_logos: "t_logo_med",
  game_engine_logos: "t_logo_med",
  character_mug_shots: "t_thumb",
};
const imageSize = (ep: string | undefined) => SIZE[ep ?? ""] ?? "t_cover_big";

function Cover({ id, size }: { id: string; size: string }) {
  const [state, setState] = useState<"load" | "ok" | "bad">("load");
  const logo = size === "t_logo_med";
  return (
    <>
      {state === "load" && <div className="sk sk-cover" role="status" aria-label="Loading the image" />}
      {state === "bad" && <div className="tip-sub">IGDB has no image with this id.</div>}
      <img
        src={`https://images.igdb.com/igdb/image/upload/${size}/${id}.jpg`}
        alt=""
        className={`mt-2 block h-auto max-h-[180px] w-auto max-w-[240px] rounded-md object-contain ${logo ? "bg-white p-2" : ""}`}
        style={state === "ok" ? undefined : { display: "none" }}
        onLoad={() => setState("ok")}
        onError={() => setState("bad")}
      />
      {state === "ok" && (
        <div className="tip-sub mt-1.5 font-mono">
          imageUrl("{id}", "{size.replace(/^t_/, "")}")
        </div>
      )}
    </>
  );
}

import type { Consts, FieldInfo } from "@/lib/query";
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
 * The names of the reference tables' ids, with igdb-kit's constant for each,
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

/**
 * The blocks of a long answer to draw: those on screen and one on each
 * side. The rest keeps its height as an empty box, so the scroll bar is the
 * answer's own.
 */
function useBlocks(box: React.RefObject<HTMLDivElement | null>, blocks: number) {
  const [near, setNear] = useState<[number, number]>([0, 1]);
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
  // Every line has one height, a taller one on a phone: read on the page.
  useLayoutEffect(() => {
    const h = blocks ? box.current?.querySelector(".ln")?.getBoundingClientRect().height : 0;
    if (h) setHeight((x) => (Math.abs(x - h) > 0.01 ? h : x));
  });
  return { near, height };
}

export function JsonView({
  data,
  find = "",
  at = 0,
  onFound,
  collapse = 0,
  endpoint,
}: JsonTools & {
  data: unknown;
  /** The table the rows come from, for the fields' types; left out where they come from several. */
  endpoint?: string;
}) {
  const label = useNames();
  const [all, setAll] = useState<Record<string, FieldInfo[]> | null>(null);
  // Folded before the first line is drawn, not after: a franchise's every
  // game drew 350,000 elements, then folded them, and the page froze for
  // the time in between.
  const [folds, setFolds] = useState(() => ({ data, collapse, shut: foldLarge(data) }));
  let { shut } = folds;
  if (folds.data !== data || folds.collapse !== collapse) {
    // Used at once: the lines below are made from these folds, not from the
    // ones of the answer before, which fit none of its paths.
    shut = folds.data === data && collapse % 2 ? foldRows(data) : foldLarge(data);
    setFolds({ data, collapse, shut });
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
  useEffect(() => {
    schema().then(setAll);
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
  const long = lines.length > WHOLE;
  const blocks = long ? Math.ceil(lines.length / BLOCK) : 0;
  const { near, height } = useBlocks(box, blocks);
  const width = useMemo(() => (long ? `${widest(lines) + 4}ch` : undefined), [lines, long]);
  const hereAt = useMemo(() => (here ? lines.findIndex((l) => l.path === here) : -1), [lines, here]);
  useEffect(() => {
    if (here) box.current?.querySelector("[data-here]")?.scrollIntoView({ block: "center" });
  }, [here]);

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

  // "$.data.0.cover.image_type" is the field cover.image_type of a row.
  const fieldPath = (path: string) =>
    path
      .replace(/^\$(\.data)?/, "")
      .split(".")
      .filter((p) => p && !/^\d+$/.test(p))
      .join(".");
  const scalar = (v: unknown, at: JsonLine["field"], path: string) => {
    if (typeof v === "string") {
      const s = <span className="t-s">{mark(JSON.stringify(v))}</span>;
      if (at?.key !== "image_id") return s;
      return (
        <span
          className="hv"
          {...side.hov(
            <>
              <b>image_id</b>, the image on IGDB&apos;s CDN
              <Cover id={v} size={imageSize(at.endpoint)} />
            </>,
            false,
          )}
          tabIndex={-1}
        >
          {s}
        </span>
      );
    }
    if (typeof v === "number") {
      const n = <span className="t-n">{mark(String(v))}</span>;
      const f = at ? field(at.endpoint, at.key) : undefined;
      // Only the reference tables are loaded with names (lib/tables).
      const row = f?.endpoint ? label(f.endpoint, v) : null;
      const time = f ? f.type === "timestamp" : DATE.test(at?.key ?? "") && v > 100000000;
      if (!row && !time) return n;
      // In a bubble, not written after the number: JSON has no comments, and
      // an answer shown is the answer sent (settled on 23/12).
      return (
        <span
          className="hv"
          {...hov(
            row ? (
              <>
                <b>{row.name}</b>
                {row.constant && <span className="tip-k">igdb-kit: {row.constant}</span>}
                <span className="tip-k">
                  To have it in the answer, select {fieldPath(path)}.{row.by}
                </span>
              </>
            ) : (
              <>
                <b>{day(v)}</b>
                <span className="tip-k">Unix time, in seconds. igdb-kit: toDate({v})</span>
              </>
            ),
            false,
          )}
          tabIndex={-1}
        >
          {n}
        </span>
      );
    }
    return <span className="t-k">{mark(String(v))}</span>;
  };

  const name = (l: JsonLine) => {
    if (l.key === null || l.kind === "close") return null;
    const k = (
      <>
        <span className="t-key">{mark(JSON.stringify(l.key))}</span>
        <span className="t-p">: </span>
      </>
    );
    const f = field(l.endpoint, l.key);
    if (!f?.description) return k;
    return (
      // The field's description is in the Fields card too: no Tab stop on
      // every key, which put 55 of them between Try it and the rest.
      <span
        {...hov(
          <>
            <b>{l.key}</b> {f.type === "relation" ? `${f.array ? "array of " : ""}${f.endpoint}` : f.type}
            <br />
            {f.description}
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
        data-here={l.path === here && l.kind !== "close" ? "" : undefined}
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
        <span style={{ width: `${l.depth * 2}ch`, flex: "none" }} />
        {name(l)}
        {l.kind === "value" ? (
          <>
            {scalar(l.value, l.field, l.path)}
            <span className="t-p">{comma}</span>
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
      <div className="json mono" onScroll={close} onKeyDown={step} ref={box}>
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
                  style={{ minWidth: width, height: on ? undefined : part.length * height }}
                >
                  {on && part.map((l, i) => draw(l, from + i))}
                </div>
              );
            })
          : lines.map(draw)}
      </div>
    </>
  );
}

export function TypeView({ endpoint }: { endpoint: string }) {
  const { s } = useQ();
  const { hov, el, close } = useTip();
  const [all, setAll] = useState<Record<string, FieldInfo[]> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    schema()
      .then((x) => (x ? setAll(x) : setFailed(true)))
      .catch(() => setFailed(true));
  }, []);
  if (failed) return <div className="empty">The schema did not load. Reload the page to see the type.</div>;
  if (!all) return <div className="json sk-lines" role="status" aria-label="Loading the schema" />;
  type Tree = Map<string, Tree>;
  const tree: Tree = new Map();
  for (const p of ["id", ...s.select]) {
    let t = tree;
    for (const part of p.split(".")) {
      if (!t.has(part)) t.set(part, new Map());
      t = t.get(part)!;
    }
  }
  const ts = (f: FieldInfo) => (f.type === "string" ? "string" : f.type === "boolean" ? "boolean" : "number");
  const lines: React.ReactNode[] = [];
  const pun = (t: string) => <span className="t-p">{t}</span>;
  const line = (depth: number, ...parts: React.ReactNode[]) =>
    lines.push(
      <div className="ln" key={lines.length}>
        <span className="fold" />
        <span style={{ width: `${depth * 2}ch`, flex: "none" }} />
        {parts}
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
              {f.description}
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
    const star = t.has("*");
    const keys = star ? (all[ep] ?? []).map((f) => f.name) : [...t.keys()];
    for (const k of keys) {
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
      ? "number"
      : s.returns === "first"
        ? "Row | null"
        : s.returns === "total"
          ? "{ data: Row[]; total: number; offset: number; limit: number; hasMore: boolean }"
          : "Row[]";
  return (
    <>
      {el}
      <div className="json mono" onScroll={close}>
        {lines}
      </div>
      <div className="type-foot">
        igdb-kit returns <code>{shape}</code>. Hover or tap a field for its description.
      </div>
    </>
  );
}
