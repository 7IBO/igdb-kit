"use client";
import { useEffect, useRef, useState } from "react";
import { type RefRow, rowLabel, schema } from "@/lib/engine";
import { article, type FieldInfo } from "@/lib/query";
import { Chevron, Close } from "./icons";

const fold = (t: string) =>
  t
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase();

/** The names a row answers to, as igdb-kit matches them: name, abbreviation, the parts of "Name (ABBR)". */
function texts(r: RefRow) {
  const all = [rowLabel(r), ...(typeof r.abbreviation === "string" ? r.abbreviation.split(",") : [])].map(
    fold,
  );
  const parts = all.flatMap(
    (t) =>
      /^(.+?)\s*\((.+)\)$/
        .exec(t)
        ?.slice(1)
        .map((p) => p.trim()) ?? [],
  );
  return [...all, ...parts].filter(Boolean);
}

/** Same rule as igdb-kit's named(): a full match, then up to 5 close names that contain the text. */
export function resolve(rows: RefRow[], name: string) {
  const w = fold(name);
  const hit = rows.filter((r) => texts(r).includes(w));
  if (hit.length) return { ids: hit.map((r) => r.id), suggestions: [] as string[] };
  const suggestions = rows
    .filter((r) => texts(r).some((t) => t.includes(w)))
    .slice(0, 5)
    .map(rowLabel);
  return { ids: [] as number[], suggestions };
}

export function short(r: RefRow) {
  return (typeof r.abbreviation === "string" && r.abbreviation) || rowLabel(r);
}

export function RefPicker({
  rows,
  values,
  onChange,
  noun,
  onError,
}: {
  rows: RefRow[];
  values: string[];
  onChange: (v: string[]) => void;
  noun: string;
  onError: (e: string | null) => void;
}) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<{ name: string; suggestions: string[] } | null>(null);
  const [active, setActive] = useState(0);
  const w = fold(text);
  const matches = rows
    .filter((r) => !values.includes(String(r.id)) && (!w || texts(r).some((t) => t.includes(w))))
    .slice(0, 30);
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
    <div className="anchor">
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: a click beside the tags reaches the input, which the keyboard reaches by Tab */}
      <div
        className="val"
        onClick={(e) => {
          if (e.target === e.currentTarget) e.currentTarget.querySelector("input")?.focus();
        }}
      >
        {values.map((v) => {
          const r = rows.find((x) => x.id === Number(v));
          return (
            <span className="tag" key={v} title={r ? `${rowLabel(r)}, id ${v}` : `id ${v}`}>
              {r ? short(r) : v}
              <button
                type="button"
                aria-label={`Remove ${r ? rowLabel(r) : v}`}
                onClick={() => onChange(values.filter((x) => x !== v))}
              >
                <Close />
              </button>
            </span>
          );
        })}
        <input
          value={text}
          placeholder={values.length ? "" : `Type ${article(noun)} ${noun} name`}
          aria-label={`Add ${article(noun)} ${noun}`}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          role="combobox"
          aria-expanded={open && matches.length > 0}
          aria-controls={`rp-${noun}`}
          aria-activedescendant={open && matches[active] ? `rp-${noun}-${matches[active].id}` : undefined}
          onChange={(e) => {
            setText(e.target.value);
            setErr(null);
            setOpen(true);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((a) => Math.min(a + 1, matches.length - 1));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            }
            if (e.key === "Escape") {
              setOpen(false);
            }
            if (e.key === "Enter" && open && matches[active] && !text.trim()) {
              e.preventDefault();
              add(matches[active].id);
              return;
            }
            if (
              e.key === "Enter" &&
              open &&
              matches[active] &&
              text.trim() &&
              !resolve(rows, text).ids.length
            ) {
              e.preventDefault();
              add(matches[active].id);
              return;
            }
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
            if (e.key === "Backspace" && !text && values.length) onChange(values.slice(0, -1));
          }}
        />
      </div>
      {err && (
        <div className="err-line" role="alert">
          No {noun} named &quot;{err.name}&quot;.{" "}
          {err.suggestions.length ? (
            <>
              Close names:{" "}
              {err.suggestions.map((s, i) => (
                <span key={s}>
                  {i ? ", " : ""}
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      const r = resolve(rows, s);
                      if (r.ids[0] !== undefined) add(r.ids[0]);
                    }}
                  >
                    {s}
                  </button>
                </span>
              ))}
            </>
          ) : (
            "Pick one from the list."
          )}
        </div>
      )}
      {open && matches.length > 0 && !err && (
        <div className="pop" role="listbox" id={`rp-${noun}`} aria-label={`${noun} names`} data-below="">
          {matches.map((r, i) => (
            <button
              type="button"
              tabIndex={-1}
              role="option"
              aria-selected={i === active}
              id={`rp-${noun}-${r.id}`}
              data-active={i === active ? "" : undefined}
              className="opt"
              key={r.id}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                add(r.id);
              }}
            >
              <span>{rowLabel(r)}</span>
              {typeof r.abbreviation === "string" && r.abbreviation !== rowLabel(r) ? (
                <small>{r.abbreviation}</small>
              ) : null}
              <small>{r.id}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** "Add field": the endpoint's fields, and through a linked field, the fields of its table. */
export function FieldMenu({
  endpoint,
  fields,
  taken,
  onPick,
  onClose,
  anchor,
}: {
  endpoint: string;
  fields: FieldInfo[];
  taken: string[];
  onPick: (path: string) => void;
  onClose: () => void;
  anchor?: React.RefObject<HTMLElement | null>;
}) {
  const [text, setText] = useState("");
  const [path, setPath] = useState<{ prefix: string; endpoint: string }[]>([]);
  const [all, setAll] = useState<Record<string, FieldInfo[]> | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    schema().then(setAll);
    const off = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node) && !anchor?.current?.contains(e.target as Node)) onClose();
    };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, [onClose, anchor]);
  const here = path.length ? path[path.length - 1] : { prefix: "", endpoint };
  const list = (path.length ? (all?.[here.endpoint] ?? []) : fields).filter(
    (f) => f.name !== "id" || path.length,
  );
  const w = text.toLowerCase();
  const shown = list.filter((f) => !w || f.name.includes(w) || f.description.toLowerCase().includes(w));
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Escape closes the menu from any of its controls
    <div
      className="pop field-menu"
      ref={ref}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <input
        autoFocus
        placeholder={path.length ? `Fields of ${here.endpoint}` : "Find a field"}
        aria-label="Find a field"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {path.length > 0 && (
        <button
          type="button"
          className="opt"
          onClick={() => {
            setPath(path.slice(0, -1));
            setText("");
          }}
        >
          <small>‹ Back to {path.length > 1 ? path[path.length - 2].endpoint : endpoint}</small>
        </button>
      )}
      {path.length > 0 && (
        <button type="button" className="opt" onClick={() => onPick(`${here.prefix}*`)}>
          <code>{here.prefix}*</code>
          <small>The whole object</small>
        </button>
      )}
      {shown.map((f) => {
        const p = `${here.prefix}${f.name}`;
        const has = taken.includes(p);
        return (
          <div key={f.name} className="fm-row">
            <button type="button" className="opt" disabled={has} onClick={() => onPick(p)}>
              <code>{f.name}</code>
              <small>{f.description || (f.endpoint ? `links to ${f.endpoint}` : f.type)}</small>
            </button>
            {f.endpoint && (
              <button
                type="button"
                className="opt fm-into"
                aria-label={`Fields of ${f.endpoint}`}
                onClick={() => {
                  setPath([...path, { prefix: `${p}.`, endpoint: f.endpoint! }]);
                  setText("");
                }}
              >
                <small className="fm-to">
                  {f.endpoint} <Chevron />
                </small>
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
