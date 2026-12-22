"use client";
import { useEffect, useRef, useState } from "react";
import { type RefRow, rowLabel, schema } from "@/lib/engine";
import type { FieldInfo } from "@/lib/query";

const fold = (t: string) => t.trim().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").normalize("NFC").toLowerCase();

/** The names a row answers to, as igdb-kit matches them: name, abbreviation, the parts of "Name (ABBR)". */
function texts(r: RefRow) {
  const all = [rowLabel(r), ...(typeof r.abbreviation === "string" ? r.abbreviation.split(",") : [])].map(fold);
  const parts = all.flatMap((t) => /^(.+?)\s*\((.+)\)$/.exec(t)?.slice(1).map((p) => p.trim()) ?? []);
  return [...all, ...parts].filter(Boolean);
}

/** Same rule as igdb-kit's named(): a full match, then up to 5 close names that contain the text. */
export function resolve(rows: RefRow[], name: string) {
  const w = fold(name);
  const hit = rows.filter((r) => texts(r).includes(w));
  if (hit.length) return { ids: hit.map((r) => r.id), suggestions: [] as string[] };
  const suggestions = rows.filter((r) => texts(r).some((t) => t.includes(w))).slice(0, 5).map(rowLabel);
  return { ids: [] as number[], suggestions };
}

export function short(r: RefRow) {
  return (typeof r.abbreviation === "string" && r.abbreviation) || rowLabel(r);
}

export function RefPicker({ rows, values, onChange, noun, onError }: { rows: RefRow[]; values: string[]; onChange: (v: string[]) => void; noun: string; onError: (e: string | null) => void }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<{ name: string; suggestions: string[] } | null>(null);
  const w = fold(text);
  const matches = rows.filter((r) => !values.includes(String(r.id)) && (!w || texts(r).some((t) => t.includes(w)))).slice(0, 30);
  useEffect(() => onError(err ? `No ${noun} named "${err.name}"` : null), [err, noun, onError]);
  const add = (id: number) => {
    onChange([...values, String(id)]);
    setText("");
    setErr(null);
  };
  const commit = () => {
    if (!text.trim()) return;
    const r = resolve(rows, text);
    if (r.ids.length) {
      onChange([...values, ...r.ids.map(String).filter((id) => !values.includes(id))]);
      setText("");
      setErr(null);
    } else setErr({ name: text.trim(), suggestions: r.suggestions });
  };
  return (
    <div style={{ position: "relative", gridColumn: "auto" }} className="val-wrap">
      <div className="val">
        {values.map((v) => {
          const r = rows.find((x) => x.id === Number(v));
          return (
            <span className="tag" key={v} title={r ? `${rowLabel(r)}, id ${v}` : `id ${v}`}>
              {r ? short(r) : v}
              <button type="button" aria-label={`Remove ${r ? rowLabel(r) : v}`} onClick={() => onChange(values.filter((x) => x !== v))}>×</button>
            </span>
          );
        })}
        <input
          value={text}
          placeholder={values.length ? "" : `Type a ${noun} name`}
          aria-label={`Add a ${noun}`}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => { setText(e.target.value); setErr(null); setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); commit(); }
            if (e.key === "Backspace" && !text && values.length) onChange(values.slice(0, -1));
          }}
        />
      </div>
      {err && (
        <div className="err-line" role="alert">
          No {noun} named &quot;{err.name}&quot;.{" "}
          {err.suggestions.length ? <>Close names:{" "}{err.suggestions.map((s, i) => (
            <span key={s}>{i ? ", " : ""}<button type="button" onMouseDown={(e) => { e.preventDefault(); const r = resolve(rows, s); if (r.ids[0] !== undefined) add(r.ids[0]); }}>{s}</button></span>
          ))}</> : "Pick one from the list."}
        </div>
      )}
      {open && matches.length > 0 && !err && (
        <div className="pop" style={{ top: 36, left: 0 }}>
          {matches.map((r) => (
            <button type="button" className="opt" key={r.id} onMouseDown={(e) => { e.preventDefault(); add(r.id); }}>
              <span>{rowLabel(r)}</span>
              {typeof r.abbreviation === "string" && r.abbreviation !== rowLabel(r) ? <small>{r.abbreviation}</small> : null}
              <small style={{ marginLeft: "auto" }}>{r.id}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** "Add field": the endpoint's fields, and through a linked field, the fields of its table. */
export function FieldMenu({ endpoint, fields, taken, onPick, onClose }: { endpoint: string; fields: FieldInfo[]; taken: string[]; onPick: (path: string) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const [path, setPath] = useState<{ prefix: string; endpoint: string }[]>([]);
  const [all, setAll] = useState<Record<string, FieldInfo[]> | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    schema().then(setAll);
    const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, [onClose]);
  const here = path.length ? path[path.length - 1] : { prefix: "", endpoint };
  const list = (path.length ? all?.[here.endpoint] ?? [] : fields).filter((f) => f.name !== "id" || path.length);
  const w = text.toLowerCase();
  const shown = list.filter((f) => !w || f.name.includes(w) || f.description.toLowerCase().includes(w));
  return (
    <div className="pop" ref={ref} style={{ top: "100%", left: 0, marginTop: 4, width: 340 }}>
      <input autoFocus placeholder={path.length ? `Fields of ${here.endpoint}` : "Find a field"} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Escape" && onClose()} />
      {path.length > 0 && (
        <button type="button" className="opt" onClick={() => { setPath(path.slice(0, -1)); setText(""); }}>
          <small>‹ Back to {path.length > 1 ? path[path.length - 2].endpoint : endpoint}</small>
        </button>
      )}
      {path.length > 0 && (
        <button type="button" className="opt" onClick={() => onPick(`${here.prefix}*`)}>
          <code>{here.prefix}*</code><small>The whole object</small>
        </button>
      )}
      {shown.map((f) => {
        const p = `${here.prefix}${f.name}`;
        const has = taken.includes(p);
        return (
          <div key={f.name} style={{ display: "flex", gap: 4 }}>
            <button type="button" className="opt" disabled={has} style={{ opacity: has ? 0.45 : 1 }} onClick={() => onPick(p)}>
              <code>{f.name}</code>
              <small>{f.description || (f.endpoint ? `links to ${f.endpoint}` : f.type)}</small>
            </button>
            {f.endpoint && (
              <button type="button" className="opt" style={{ width: "auto", flex: "none" }} aria-label={`Fields of ${f.endpoint}`} onClick={() => { setPath([...path, { prefix: `${p}.`, endpoint: f.endpoint! }]); setText(""); }}>
                <small>{f.endpoint} ›</small>
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
