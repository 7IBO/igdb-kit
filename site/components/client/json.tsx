"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  above,
  fieldPath,
  findIn,
  foldLarge,
  foldRows,
  indexOf,
  type JsonLine,
  keepFolds,
  linesOf,
  sameRows,
  sizeOf,
  widest,
} from "@/lib/json-lines";
import { usePhone } from "@/lib/phone";
import type { FieldInfo } from "@/lib/query";
import { count } from "@/lib/summary";
import { schema } from "@/lib/tables";
import { Drawn } from "./drawn";
import { Chevron } from "./icons";
import { BLOCK, FIRST, useBlocks, WHOLE } from "./json-blocks";
import { holdFor, type Place } from "./json-place";
import { type Explain, type LinkAt, type Say, sayKey, sayValue, useNames } from "./json-value";
import { useTip } from "./tip";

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
    // The same rows with one more field: what the reader opened stays open,
    // or the line they touched is gone.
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

  // Every row folded from the middle of a long answer: its first line comes
  // back on screen, or the reader is left under an answer that ended.
  const folded = useRef(collapse);
  useLayoutEffect(() => {
    if (folded.current === collapse) return;
    folded.current = collapse;
    const root = box.current;
    if (!root) return;
    root.scrollTop = 0;
    if (root.getBoundingClientRect().top < 0) root.closest(".panel")?.scrollIntoView({ behavior: "instant" });
  }, [collapse]);

  // The field asked for makes the code above longer, and pushes the answer
  // down before the new one is there: the line stays under the pointer.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as the run starts
  useLayoutEffect(() => {
    if (waits && place && box.current) return holdFor(12, box.current, place);
  }, [waits]);

  /** Opens the card of an id, at the word that has the focus. */
  const open = (path: string, via: string, endpoint: string, ids: number[], id: number | null) => {
    const at = document.activeElement;
    close();
    if (at) onLink?.({ at, path, field: fieldPath(path), via, endpoint, ids, id });
  };
  const say: Say = {
    data,
    endpoint,
    find,
    field,
    label,
    explain,
    hov,
    beside: side.hov,
    open: onLink && open,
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
          {sayKey(say, l)}
          {l.kind === "value" ? (
            <>
              {sayValue(say, l.value, l.field, l.path)}
              <span className="t-p">{comma}</span>
            </>
          ) : l.kind === "list" ? (
            <>
              <span className="t-p">[</span>
              {(l.value as number[]).map((x, n) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: the members of an answer never move
                <span key={n}>
                  {n > 0 && <span className="t-p">, </span>}
                  {sayValue(say, x, l.field, `${l.path}.${n}`, l.value as number[])}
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
      {/* Before what they explain: after it, Tab meets the bubble's own guard
          and the focus goes back to the top of the page. */}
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
