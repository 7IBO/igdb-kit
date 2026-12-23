"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { type RefRow, refTables, rowLabel, schema } from "@/lib/tables";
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

import type { FieldInfo } from "@/lib/query";
import { useQ } from "./store";
import { useTip } from "./tip";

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

/** A date as a comment beside its Unix time: "17 May 2015", with the hour when it has one. */
const day = (v: number) => {
  const d = new Date(v * 1000);
  return v % 86400 === 0 ? fmtDay.format(d) : `${fmt.format(d).replace(" at ", ", ")} UTC`;
};

const LINES = 1500;

/**
 * Where a text stands in the answer: the path of each key or value that
 * holds it, folded or not, so the count is the answer's and not the
 * screen's.
 */
function findIn(data: unknown, text: string) {
  const w = text.toLowerCase();
  const out: string[] = [];
  const walk = (v: unknown, p: string, key: string | null) => {
    const inKey = key?.toLowerCase().includes(w) ?? false;
    if (v && typeof v === "object") {
      if (inKey) out.push(p);
      const arr = Array.isArray(v);
      for (const [k, x] of Object.entries(v)) walk(x, `${p}.${k}`, arr ? null : k);
    } else if (inKey || String(v).toLowerCase().includes(w)) out.push(p);
  };
  if (w) walk(data, "$", null);
  return out;
}
/** Every path above one, itself left out: "$.0.cover.id" is under $, $.0 and $.0.cover. */
const above = (p: string) => {
  const parts = p.split(".");
  return parts.slice(1).map((_, i) => parts.slice(0, i + 1).join("."));
};

function foldLarge(data: unknown) {
  let lines = 0;
  const count = (v: unknown) => {
    if (lines > LINES) return;
    lines++;
    if (v && typeof v === "object") for (const x of Object.values(v)) count(x);
  };
  count(data);
  const shut = new Set<string>();
  if (lines <= LINES) return shut;
  // The rows are at depth 1 ($ or $.data), their objects one level under.
  const walk = (v: unknown, p: string, depth: number, rows: number) => {
    if (!v || typeof v !== "object") return;
    if (depth > rows) {
      shut.add(p);
      return;
    }
    for (const [k, x] of Object.entries(v)) walk(x, `${p}.${k}`, depth + 1, rows);
  };
  const wrapped = data && typeof data === "object" && !Array.isArray(data) && "data" in data;
  walk(data, "$", 0, wrapped ? 2 : 1);
  return shut;
}

/** Every row on one line, for Collapse all; one opened again shows as foldLarge leaves it. */
function foldRows(data: unknown) {
  const shut = foldLarge(data);
  const inner = (data as { data?: unknown } | null)?.data;
  const [rows, at] = Array.isArray(inner) ? [inner, "$.data"] : [data, "$"];
  if (rows && typeof rows === "object")
    for (const [k, x] of Object.entries(rows)) if (x && typeof x === "object") shut.add(`${at}.${k}`);
  return shut;
}

/** The names of the reference tables' ids, loaded once for the page: a guide has no query store. */
function useNames() {
  const [refs, setRefs] = useState<Record<string, RefRow[]> | null>(null);
  useEffect(() => {
    refTables().then(setRefs);
  }, []);
  return (endpoint: string, id: number) => {
    const r = refs?.[endpoint]?.find((x) => x.id === id);
    return r ? rowLabel(r) : null;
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
  const [closed, setClosed] = useState<Set<string>>(() => foldLarge(data));
  const [more, setMore] = useState(false);
  const [seen, setSeen] = useState({ data, collapse });
  if (seen.data !== data) {
    setSeen({ data, collapse });
    setMore(false);
    setClosed(foldLarge(data));
  } else if (seen.collapse !== collapse) {
    setSeen({ data, collapse });
    if (collapse % 2) {
      // Every row on one line.
      setMore(true);
      setClosed(foldRows(data));
    } else setClosed(foldLarge(data));
  }
  const { hov, el, close } = useTip();
  // The image opens beside its value, so width, height and url stay in view.
  const side = useTip("right");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    schema().then(setAll);
  }, []);
  const found = useMemo(() => findIn(data, find), [data, find]);
  const here = found.length ? (found[at % found.length] as string) : null;
  // The match shown is opened, with what holds it; the other folds stay.
  const openFor = useMemo(() => new Set(here ? above(here) : []), [here]);
  useEffect(() => onFound?.(found.length), [found.length, onFound]);
  useEffect(() => {
    if (here) box.current?.querySelector("[data-here]")?.scrollIntoView({ block: "center" });
  }, [here]);

  const lines: React.ReactNode[] = [];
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
  const field = (ep: string | undefined, key: string) =>
    ep ? all?.[ep]?.find((f) => f.name === key) : undefined;

  const scalar = (v: unknown, key: string, ep: string | undefined) => {
    if (typeof v === "string") {
      const s = <span className="t-s">{mark(JSON.stringify(v))}</span>;
      if (key === "image_id") {
        return (
          <span
            className="hv"
            {...side.hov(
              <>
                <b>image_id</b>, the image on IGDB&apos;s CDN
                <Cover id={v} size={imageSize(ep)} />
              </>,
              false,
            )}
            tabIndex={-1}
          >
            {s}
          </span>
        );
      }
      return s;
    }
    if (typeof v === "number") {
      return <span className="t-n">{mark(String(v))}</span>;
    }
    return <span className="t-k">{mark(String(v))}</span>;
  };

  const node = (
    v: unknown,
    path: string,
    key: string | null,
    ep: string | undefined,
    depth: number,
    last: boolean,
    owner?: { key: string; ep: string | undefined },
  ) => {
    const comma = last ? "" : ",";
    const pad = <span style={{ width: `${depth * 2}ch`, flex: "none" }} />;
    const k =
      key !== null ? (
        <>
          <span className="t-key">{mark(JSON.stringify(key))}</span>
          <span className="t-p">: </span>
        </>
      ) : null;
    const tipFor = key ? field(ep, key) : undefined;
    const kk =
      k && tipFor?.description ? (
        // The field's description is in the Fields card too: no Tab stop on
        // every key, which put 55 of them between Try it and the rest.
        <span
          {...hov(
            <>
              <b>{key}</b>{" "}
              {tipFor.type === "relation"
                ? `${tipFor.array ? "array of " : ""}${tipFor.endpoint}`
                : tipFor.type}
              <br />
              {tipFor.description}
            </>,
            false,
          )}
        >
          {k}
        </span>
      ) : (
        k
      );
    if (v && typeof v === "object") {
      const arr = Array.isArray(v);
      const entries = arr ? (v as unknown[]).map((x, i) => [String(i), x] as const) : Object.entries(v);
      const shut = closed.has(path) && !openFor.has(path);
      const toggle = () =>
        setClosed((c) => {
          const n = new Set(c);
          if (n.has(path)) n.delete(path);
          else n.add(path);
          return n;
        });
      const childEp = key && tipFor?.endpoint ? tipFor.endpoint : ep;
      if (entries.length === 0) {
        lines.push(
          <div className="ln" key={path} data-here={path === here ? "" : undefined}>
            <span className="fold" />
            {pad}
            {kk}
            <span className="t-p">
              {arr ? "[]" : "{}"}
              {comma}
            </span>
          </div>,
        );
        return;
      }
      if (shut) {
        lines.push(
          <div className="ln" key={path} data-here={path === here ? "" : undefined}>
            <button
              type="button"
              className="fold"
              tabIndex={lines.length ? -1 : 0}
              onClick={toggle}
              aria-label="Expand"
              aria-expanded="false"
            >
              <Chevron />
            </button>
            {pad}
            {kk}
            <span className="t-p">
              {arr ? "[" : "{"} … {arr ? "]" : "}"}
              {comma}
            </span>
            <span className="note">
              {" "}
              {entries.length}{" "}
              {arr ? (entries.length === 1 ? "item" : "items") : entries.length === 1 ? "key" : "keys"}
            </span>
          </div>,
        );
        return;
      }
      lines.push(
        <div className="ln" key={`${path}(`} data-here={path === here ? "" : undefined}>
          <button
            type="button"
            className="fold"
            tabIndex={lines.length ? -1 : 0}
            onClick={toggle}
            aria-label="Collapse"
            aria-expanded="true"
          >
            <Chevron open />
          </button>
          {pad}
          {kk}
          <span className="t-p">{arr ? "[" : "{"}</span>
        </div>,
      );
      const top = depth === 0 || (depth === 1 && path === "$.data");
      // The answer has the height of the window now: a usual page of rows
      // shows whole, a long one stops at 20 with the rest a click away.
      const cap = top && arr && !more && !openFor.has(path) && entries.length > 25 ? 20 : entries.length;
      // The members of a list of ids are read as the list's field: each
      // id of "genres": [5, 12] opens its genre's name like a single one.
      const own = arr && key ? { key, ep } : arr ? owner : undefined;
      entries.slice(0, cap).forEach(([ck, cv], i) => {
        node(
          cv,
          `${path}.${ck}`,
          arr ? null : ck,
          childEp,
          depth + 1,
          i === cap - 1 && cap === entries.length,
          own,
        );
      });
      if (cap < entries.length) {
        lines.push(
          <div className="ln" key={`${path}more`} data-more="">
            {pad}
            <button type="button" className="btn sm" onClick={() => setMore(true)}>
              Show {entries.length - cap} more
            </button>
          </div>,
        );
      }
      lines.push(
        <div className="ln" key={`${path})`}>
          <span className="fold" />
          {pad}
          <span className="t-p">
            {arr ? "]" : "}"}
            {comma}
          </span>
        </div>,
      );
      return;
    }
    lines.push(
      <div className="ln" key={path} data-here={path === here ? "" : undefined}>
        <span className="fold" />
        {pad}
        {kk}
        {scalar(v, key ?? owner?.key ?? "", key ? ep : (owner?.ep ?? ep))}
        <span className="t-p">{comma}</span>
        {/* What the number means, as a comment beside it: the name of a
            reference table's id, the day of a Unix time. igdb-kit returns the
            number, as IGDB does, and its constant (ImageType.MainCover) is
            what code compares it with. */}
        {(() => {
          if (typeof v !== "number") return null;
          const k = key ?? owner?.key ?? "";
          const target = field(key ? ep : (owner?.ep ?? ep), k)?.endpoint;
          // Only the reference tables are loaded with names (lib/tables).
          const means = target ? label(target, v) : DATE.test(k) && v > 100000000 ? day(v) : null;
          return means ? <span className="t-c">{` // ${means}`}</span> : null;
        })()}
      </div>,
    );
  };
  node(data, "$", null, endpoint, 0, true);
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
        {lines}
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
