"use client";
import { Fragment, useEffect, useState } from "react";
import { schema } from "@/lib/engine";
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

const LINES = 1500;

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

export function JsonView({
  data,
  find,
  collapse,
  endpoint,
}: {
  data: unknown;
  find: string;
  collapse: number;
  endpoint: string;
}) {
  const { label, refs } = useQ();
  const [all, setAll] = useState<Record<string, FieldInfo[]> | null>(null);
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [more, setMore] = useState(false);
  const { hov, el, close } = useTip();
  // The image opens beside its value, so width, height and url stay in view.
  const side = useTip("right");
  useEffect(() => {
    schema().then(setAll);
  }, []);
  useEffect(() => {
    if (!collapse) return;
    if (collapse % 2 === 0) {
      setClosed(new Set());
      return;
    }
    setMore(true);
    const c = new Set<string>();
    const walk = (v: unknown, p: string, depth: number) => {
      if (v && typeof v === "object") {
        if (depth >= 1) c.add(p);
        for (const [k, x] of Object.entries(v)) walk(x, `${p}.${k}`, depth + 1);
      }
    };
    walk(data, "$", 0);
    setClosed(c);
  }, [collapse, data]);
  // A large answer (a franchise's every game, in full, in each row) opens
  // with the objects inside each row folded: 350,000 lines drawn at once
  // froze the page. Each fold says how many items it holds and opens on a
  // click.
  useEffect(() => {
    setMore(false);
    setClosed(foldLarge(data));
  }, [data]);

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
    const f = field(ep, key);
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
            )}
          >
            {s}
          </span>
        );
      }
      return s;
    }
    if (typeof v === "number") {
      const n = <span className="t-n">{mark(String(v))}</span>;
      if (DATE.test(key) && v > 100000000) {
        return (
          <span
            className="hv"
            {...hov(
              <>
                <b>{fmt.format(new Date(v * 1000)).replace(" at ", ", ")} UTC</b>
                <br />
                Unix time in seconds, as IGDB stores it.
              </>,
            )}
          >
            {n}
          </span>
        );
      }
      const target = f?.endpoint ?? (key === "id" ? undefined : undefined);
      const name = target ? label(target, v) : null;
      if (target && !name && !refs) {
        return (
          <span
            className="hv"
            {...hov(
              <>
                <div className="sk sk-name" role="status" aria-label="Loading the name" />
                {target} {v}, from the table shipped in igdb-kit.
              </>,
            )}
          >
            {n}
          </span>
        );
      }
      if (name) {
        return (
          <span
            className="hv"
            {...hov(
              <>
                <b>{name}</b>
                <br />
                {target} {v}, from the table shipped in igdb-kit.
              </>,
            )}
          >
            {n}
          </span>
        );
      }
      return n;
    }
    return <span className="t-k">{String(v)}</span>;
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
      const shut = closed.has(path);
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
          <div className="ln" key={path}>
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
          <div className="ln" key={path}>
            <button type="button" className="fold" onClick={toggle} aria-label="Expand" aria-expanded="false">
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
        <div className="ln" key={`${path}(`}>
          <button type="button" className="fold" onClick={toggle} aria-label="Collapse" aria-expanded="true">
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
      const cap = top && arr && !more && entries.length > 25 ? 20 : entries.length;
      // The members of a list of ids are read as the list's field: each
      // id of "genres": [5, 12] opens its genre's name like a single one.
      const own = arr && key ? { key, ep } : arr ? owner : undefined;
      entries
        .slice(0, cap)
        .forEach(([ck, cv], i) =>
          node(
            cv,
            `${path}.${ck}`,
            arr ? null : ck,
            childEp,
            depth + 1,
            i === cap - 1 && cap === entries.length,
            own,
          ),
        );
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
      <div className="ln" key={path}>
        <span className="fold" />
        {pad}
        {kk}
        {scalar(v, key ?? owner?.key ?? "", key ? ep : (owner?.ep ?? ep))}
        <span className="t-p">{comma}</span>
        {/* An id of a reference table reads with its name beside it, as a
            comment: igdb-kit returns the id, as IGDB does, and its constant
            (ImageType.MainCover) is what code compares it with. */}
        {(() => {
          const k = key ?? owner?.key ?? "";
          const target = typeof v === "number" ? field(key ? ep : (owner?.ep ?? ep), k)?.endpoint : undefined;
          // Only the reference tables are loaded with names (lib/engine).
          const name = target ? label(target, v as number) : null;
          return name ? <span className="t-c"> // {name}</span> : null;
        })()}
      </div>,
    );
  };
  const root =
    data && typeof data === "object" && !Array.isArray(data) && "data" in (data as object) ? data : data;
  node(root, "$", null, endpoint, 0, true);
  return (
    <>
      <div className="json mono" onScroll={close}>
        {lines.map((l, i) => (
          <Fragment key={i}>{l}</Fragment>
        ))}
      </div>
      {el}
      {side.el}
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
  const P = (t: string) => <span className="t-p">{t}</span>;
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
          )
        : {})}
    >
      <span className="t-key">{f.name}</span>
      {P(`${opt}: `)}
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
        line(depth, key(f, opt), P("{"));
        walk(sub, f.endpoint, depth + 1);
        line(depth, P(`}${f.array ? "[]" : ""};`));
      } else
        line(
          depth,
          key(f, opt),
          <span className="t-ty">{f.endpoint ? "number" : ts(f)}</span>,
          P(`${f.array ? "[]" : ""};`),
        );
    }
  };
  line(0, <span className="t-kw">type </span>, <span className="t-ty">Row</span>, P(" = {"));
  walk(tree, endpoint, 1);
  line(0, P("};"));
  const shape =
    s.returns === "count"
      ? "number"
      : s.returns === "first"
        ? "Row | null"
        : s.returns === "total"
          ? "{ data: Row[]; total: number }"
          : "Row[]";
  return (
    <>
      <div className="json mono" onScroll={close}>
        {lines}
      </div>
      <div className="type-foot">
        igdb-kit returns <code>{shape}</code>. Hover or tap a field for its description.
      </div>
      {el}
    </>
  );
}
