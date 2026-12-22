"use client";
import { Fragment, useEffect, useState } from "react";
import { BASE, schema } from "@/lib/engine";

let coversP: Promise<Record<string, string>> | null = null;
const covers = () => (coversP ??= fetch(`${BASE}/covers.json`).then((r) => r.json()).catch(() => ({})));

function Cover({ id }: { id: string }) {
  const [src, setSrc] = useState<string | null | undefined>(undefined);
  useEffect(() => { covers().then((c) => setSrc(c[id] ?? null)); }, [id]);
  if (src === undefined) return <div className="sk sk-cover" role="status" aria-label="Loading the image" />;
  if (src === null) return <div style={{ marginTop: 6 }}>Only the covers of the sample are in this preview.</div>;
  return <img src={src} alt="" />;
}
import type { FieldInfo } from "@/lib/query";
import { useQ } from "./store";

type Tip = { x: number; y: number; html: React.ReactNode } | null;
const DATE = /(_date|_at|^date|^start_time|^end_time)$/;
const fmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

export function JsonView({ data, find, collapse, endpoint }: { data: unknown; find: string; collapse: number; endpoint: string }) {
  const { label, refs } = useQ();
  const [all, setAll] = useState<Record<string, FieldInfo[]> | null>(null);
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const [more, setMore] = useState(false);
  const [tip, setTip] = useState<Tip>(null);
  useEffect(() => { schema().then(setAll); }, []);
  useEffect(() => {
    if (!tip) return;
    const close = () => setTip(null);
    window.addEventListener("scroll", close, { passive: true });
    document.addEventListener("click", close);
    return () => { window.removeEventListener("scroll", close); document.removeEventListener("click", close); };
  }, [tip]);
  useEffect(() => {
    if (!collapse) return;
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
  useEffect(() => { setMore(false); setClosed(new Set()); }, [data]);

  const lines: React.ReactNode[] = [];
  const mark = (t: string) => {
    if (!find) return t;
    const i = t.toLowerCase().indexOf(find.toLowerCase());
    if (i < 0) return t;
    return <>{t.slice(0, i)}<mark>{t.slice(i, i + find.length)}</mark>{t.slice(i + find.length)}</>;
  };
  const show = (e: { currentTarget: EventTarget }, html: React.ReactNode) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const half = Math.min(160, window.innerWidth / 2 - 8);
    const x = Math.min(Math.max(r.left + r.width / 2, half + 8), window.innerWidth - half - 8);
    setTip({ x, y: r.bottom + 6, html });
  };
  // A bubble opens on a mouse hover, a tap or the keyboard's focus, and a
  // second tap or a tap elsewhere closes it.
  const hov = (html: React.ReactNode) => ({
    tabIndex: 0,
    onPointerEnter: (e: React.PointerEvent) => { if (e.pointerType === "mouse") show(e, html); },
    onPointerLeave: (e: React.PointerEvent) => { if (e.pointerType === "mouse") setTip(null); },
    onClick: (e: React.MouseEvent) => { e.stopPropagation(); show(e, html); },
    onFocus: (e: React.FocusEvent) => show(e, html),
    onBlur: () => setTip(null),
  });
  const field = (ep: string | undefined, key: string) => (ep ? all?.[ep]?.find((f) => f.name === key) : undefined);

  const scalar = (v: unknown, key: string, ep: string | undefined) => {
    const f = field(ep, key);
    if (typeof v === "string") {
      const s = <span className="t-s">{mark(JSON.stringify(v))}</span>;
      if (key === "image_id") {
        return <span className="hv" {...hov(<><b>image_id</b>, the image on IGDB&apos;s CDN<Cover id={v} /></>)}>{s}</span>;
      }
      return s;
    }
    if (typeof v === "number") {
      const n = <span className="t-n">{mark(String(v))}</span>;
      if (DATE.test(key) && v > 100000000) {
        return <span className="hv" {...hov(<><b>{fmt.format(new Date(v * 1000)).replace(" at ", ", ")} UTC</b><br />Unix time in seconds, as IGDB stores it.</>)}>{n}</span>;
      }
      const target = f?.endpoint ?? (key === "id" ? undefined : undefined);
      const name = target ? label(target, v) : null;
      if (target && !name && !refs) {
        return <span className="hv" {...hov(<><div className="sk" style={{ width: 120, height: 12, margin: "3px 0 6px" }} role="status" aria-label="Loading the name" />{target} {v}, from the table shipped in igdb-kit.</>)}>{n}</span>;
      }
      if (name) {
        return <span className="hv" {...hov(<><b>{name}</b><br />{target} {v}, from the table shipped in igdb-kit.</>)}>{n}</span>;
      }
      return n;
    }
    return <span className="t-k">{String(v)}</span>;
  };

  const node = (v: unknown, path: string, key: string | null, ep: string | undefined, depth: number, last: boolean) => {
    const comma = last ? "" : ",";
    const pad = <span style={{ width: `${depth * 2}ch`, flex: "none" }} />;
    const k = key !== null ? <><span className="t-key">{mark(JSON.stringify(key))}</span><span className="t-p">: </span></> : null;
    const tipFor = key ? field(ep, key) : undefined;
    const kk = k && tipFor?.description ? <span {...hov(<><b>{key}</b> {tipFor.type === "relation" ? `${tipFor.array ? "array of " : ""}${tipFor.endpoint}` : tipFor.type}<br />{tipFor.description}</>)}>{k}</span> : k;
    if (v && typeof v === "object") {
      const arr = Array.isArray(v);
      const entries = arr ? (v as unknown[]).map((x, i) => [String(i), x] as const) : Object.entries(v);
      const shut = closed.has(path);
      const toggle = () => setClosed((c) => { const n = new Set(c); if (n.has(path)) n.delete(path); else n.add(path); return n; });
      const childEp = key && tipFor?.endpoint ? tipFor.endpoint : ep;
      if (shut || entries.length === 0) {
        lines.push(<div className="ln" key={path}><button type="button" className="fold" onClick={toggle} aria-label="Expand">{entries.length ? "›" : ""}</button>{pad}{kk}<span className="t-p">{arr ? "[" : "{"}{entries.length ? " … " : ""}{arr ? "]" : "}"}{comma}</span>{shut && <span className="note"> {entries.length} {arr ? "items" : "keys"}</span>}</div>);
        return;
      }
      lines.push(<div className="ln" key={`${path}(`}><button type="button" className="fold" onClick={toggle} aria-label="Collapse">⌄</button>{pad}{kk}<span className="t-p">{arr ? "[" : "{"}</span></div>);
      const cap = depth === 0 && arr && !more && entries.length > 3 ? 2 : entries.length;
      entries.slice(0, cap).forEach(([ck, cv], i) => node(cv, `${path}.${ck}`, arr ? null : ck, arr ? childEp : childEp, depth + 1, i === cap - 1 && cap === entries.length));
      if (cap < entries.length) {
        lines.push(<div className="ln" key={`${path}more`} style={{ padding: "4px 0 4px 18px" }}>{pad}<button type="button" className="btn" style={{ height: 26 }} onClick={() => setMore(true)}>Show {entries.length - cap} more</button></div>);
      }
      lines.push(<div className="ln" key={`${path})`}><span className="fold" />{pad}<span className="t-p">{arr ? "]" : "}"}{comma}</span></div>);
      return;
    }
    lines.push(<div className="ln" key={path}><span className="fold" />{pad}{kk}{scalar(v, key ?? "", ep)}<span className="t-p">{comma}</span></div>);
  };
  const root = data && typeof data === "object" && !Array.isArray(data) && "data" in (data as object) ? data : data;
  node(root, "$", null, endpoint, 0, true);
  return (
    <>
      <div className="json mono" onScroll={() => setTip(null)} onClick={() => setTip(null)}>{lines.map((l, i) => <Fragment key={i}>{l}</Fragment>)}</div>
      {tip && <div className="tip" style={{ left: tip.x, top: tip.y }}>{tip.html}</div>}
    </>
  );
}

export function TypeView({ endpoint }: { endpoint: string }) {
  const { s } = useQ();
  const [all, setAll] = useState<Record<string, FieldInfo[]> | null>(null);
  useEffect(() => { schema().then(setAll); }, []);
  if (!all) return <div className="empty">Loading the schema…</div>;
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
  const out: string[] = [];
  const walk = (t: Tree, ep: string, depth: number) => {
    const pad = "  ".repeat(depth);
    const star = t.has("*");
    const keys = star ? (all[ep] ?? []).map((f) => f.name) : [...t.keys()];
    for (const k of keys) {
      const f = all[ep]?.find((x) => x.name === k);
      if (!f) continue;
      const sub = t.get(k);
      const opt = k === "id" ? "" : "?";
      if (f.endpoint && sub && sub.size) {
        out.push(`${pad}${k}${opt}: {`);
        walk(sub, f.endpoint, depth + 1);
        out.push(`${pad}}${f.array ? "[]" : ""};`);
      } else out.push(`${pad}${k}${opt}: ${f.endpoint ? "number" : ts(f)}${f.array ? "[]" : ""};${f.description ? `  // ${f.description}` : ""}`);
    }
  };
  out.push(`type Row = {`);
  walk(tree, endpoint, 1);
  out.push("};");
  const shape = s.returns === "count" ? "number" : s.returns === "first" ? "Row | null" : s.returns === "total" ? "{ data: Row[]; total: number }" : "Row[]";
  out.push(`// igdb-kit returns ${shape}`);
  return <pre className="code json" style={{ whiteSpace: "pre" }}>{out.join("\n")}</pre>;
}
