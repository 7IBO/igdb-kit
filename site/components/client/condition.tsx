"use client";
import { useCallback, useRef, useState } from "react";
import { told } from "@/lib/advice";
import { cn } from "@/lib/cn";
import {
  isList,
  joinList,
  noValue,
  OP_HELP,
  OP_LABEL,
  oneValue,
  opApi,
  opFor,
  opNote,
  opsFor,
  splitList,
  valueError,
} from "@/lib/ops";
import { type Cond, type Op, typeHint } from "@/lib/query";
import { singular } from "@/lib/singular";
import { Breaks } from "../breaks";
import { control, fieldMenu } from "../ui/menu";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { FieldMenu } from "./field-menu";
import { Close, Down } from "./icons";
import { NamePicker, RefPicker } from "./picker";
import { Seg, Stepper } from "./seg";
import { Select } from "./select";
import { useQ } from "./store";
import { useTip } from "./tip";

function toDate(v: string) {
  const n = Number(v);
  return Number.isFinite(n) && v ? new Date(n * 1000).toISOString().slice(0, 10) : "";
}

function ValueEditor({
  c,
  onChange,
  onError,
}: {
  c: Cond;
  onChange: (v: string[]) => void;
  onError: (e: string | null) => void;
}) {
  const { field, refs } = useQ();
  const f = field(c.field);
  if (!f || noValue(c.op)) return <div />;
  const table = f.endpoint ? refs?.[f.endpoint] : undefined;
  if (f.endpoint && table) {
    return (
      <RefPicker
        rows={table}
        values={c.values}
        onChange={onChange}
        noun={singular(f.endpoint).replace(/_/g, " ")}
        onError={onError}
      />
    );
  }
  if (f.type === "boolean")
    return (
      <Seg
        label={c.field}
        options={[
          ["true", "true"],
          ["false", "false"],
        ]}
        value={(c.values[0] as "true" | "false") ?? "true"}
        onChange={(v) => onChange([v])}
      />
    );
  if (f.type === "timestamp") {
    const secs = (d: string) => (d ? String(Math.floor(Date.parse(`${d}T00:00:00Z`) / 1000)) : "");
    // Typed as igdb-kit takes it, year first: the same text in the field
    // and in the code, whatever the browser's language.
    const date = (i: number, label: string) => (
      <input
        className="date"
        aria-label={`${c.field} ${label}, year-month-day`}
        placeholder="2024-01-01"
        inputMode="numeric"
        maxLength={10}
        defaultValue={toDate(c.values[i] ?? "")}
        onChange={(e) => {
          const t = e.target.value.trim();
          const ok = /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(Date.parse(`${t}T00:00:00Z`));
          onError(t && !ok ? `"${t}" is not a date: write it year-month-day, as 2024-01-01` : null);
          const v = [...c.values];
          v[i] = ok ? secs(t) : "";
          onChange(v[0] ? v.slice(0, c.op === "between" ? 2 : 1) : []);
        }}
      />
    );
    return (
      <div className="val gap-2">
        {date(0, c.op === "between" ? "from" : "date")}
        {c.op === "between" && (
          <>
            <span className="text-muted-foreground">to</span>
            {date(1, "to, excluded")}
          </>
        )}
      </div>
    );
  }
  if ((f.type === "number" || f.type === "integer") && !isList(c.op)) {
    return (
      <Stepper
        label={c.field}
        value={c.values[0] === undefined ? null : Number(c.values[0])}
        min={-Infinity}
        step={f.name.includes("rating") && !f.name.includes("count") ? 5 : 1}
        onChange={(n) => onChange([String(n)])}
      />
    );
  }
  // named() takes names, which igdb-kit turns into ids before sending.
  if (c.op === "named" && f.endpoint)
    return (
      <NamePicker
        endpoint={f.endpoint}
        noun={singular(f.endpoint).replace(/_/g, " ")}
        values={c.values}
        onChange={onChange}
      />
    );
  // A link to a table igdb-kit ships no names for takes ids, checked as
  // numbers, never free text.
  const ids = Boolean(f.endpoint) || (isList(c.op) && (f.type === "integer" || f.type === "number"));
  return (
    <div className="val">
      <input
        aria-label={`${c.field} value`}
        placeholder={
          ids ? (isList(c.op) ? `${f.endpoint ? "ids" : "numbers"}, separated by commas` : "an id") : "value"
        }
        inputMode={ids ? "numeric" : undefined}
        defaultValue={ids || isList(c.op) ? joinList(c.values) : c.values[0]}
        onChange={(e) => {
          const list = ids || isList(c.op) ? splitList(e.target.value) : [e.target.value];
          const bad = ids ? list.map((x) => valueError(f, c.op, x)).find(Boolean) : null;
          onError(bad ?? null);
          onChange(bad ? [] : list);
        }}
      />
    </div>
  );
}

/** The field of a condition: one of the table's, one of a table it links to, or a filter of igdb-kit. */
function FieldButton({ value, onChange }: { value: string; onChange: (path: string) => void }) {
  const { s, fields, field } = useQ();
  const [open, setOpen] = useState(!value);
  const { show, el, close } = useTip();
  const f = field(value);
  return (
    <>
      <Popover
        open={open}
        onOpenChange={(o) => {
          close();
          setOpen(o);
        }}
      >
        <PopoverTrigger
          aria-label={`Field: ${value || "none"}`}
          className={cn(
            control,
            "cond-field group flex h-auto min-h-8 w-full min-w-0 cursor-pointer items-center justify-between gap-2 py-1.5 text-left leading-5 in-[.qf]:shadow-none in-[.qf]:hover:bg-secondary",
          )}
          onPointerEnter={(e) => {
            if (e.pointerType === "mouse" && f && !open)
              show(
                e,
                <>
                  {value.includes(".") && <b className="mono block">{value}</b>}
                  <span className="tip-k">{typeHint(f)}</span>
                  {told(f.description, f.advice) || "No description in IGDB's docs."}
                </>,
              );
          }}
          onPointerLeave={close}
        >
          {/* Read whole, on two lines when it is long: a tap shows no bubble. */}
          <span className={cn("min-w-0 wrap-break-word", value ? "font-mono" : "text-muted-foreground")}>
            {value ? <Breaks>{`${value}${f?.type === "kit" ? "()" : ""}`}</Breaks> : "Field"}
          </span>
          <Down className="flex-none text-muted-foreground transition-transform group-data-popup-open:rotate-180" />
        </PopoverTrigger>
        <PopoverContent title="Field to filter on" tall className={fieldMenu}>
          <FieldMenu
            mode="where"
            endpoint={s.endpoint}
            fields={fields}
            taken={value ? [value] : []}
            onClose={() => setOpen(false)}
            onPick={(p) => {
              setOpen(false);
              if (typeof p === "string" && p !== value) onChange(p);
            }}
          />
        </PopoverContent>
      </Popover>
      {el}
    </>
  );
}

export function WhereRow({ c }: { c: Cond }) {
  const { set, field, setError } = useQ();
  const f = field(c.field);
  const ops = f ? opsFor(f) : [];
  const update = (patch: Partial<Cond>) =>
    set((q) => ({ ...q, where: q.where.map((x) => (x.id === c.id ? { ...x, ...patch } : x)) }));
  const onError = useCallback((e: string | null) => setError(c.id, e), [c.id, setError]);
  const row = useRef<HTMLDivElement>(null);
  // Another operator starts its field again. One that follows from a second
  // id does not: the list being picked from would close.
  const [turn, setTurn] = useState(0);
  return (
    <div className="where" ref={row}>
      <FieldButton
        value={c.field}
        onChange={(v) => {
          const nf = field(v);
          if (!nf) return;
          // An id is asked for by its value, never "at least 1942".
          const op = nf.name === "id" ? "eq" : (opsFor(nf)[0] ?? "eq");
          update({ field: v, op, values: [] });
          setError(c.id, null);
          // Next comes the value: the menu gives the focus back to its
          // button first, so the move waits for it.
          // On a phone it would open the keyboard, over the condition itself.
          if (matchMedia("(pointer: coarse)").matches) return;
          setTimeout(() => {
            const cell = row.current?.querySelector(".vcell");
            (
              cell?.querySelector<HTMLElement>("input") ?? cell?.querySelector<HTMLElement>("button")
            )?.focus();
          }, 80);
        }}
      />
      {/* developedBy("…") is the whole condition: no operator to choose. */}
      {f?.type === "kit" ? (
        <span className="no-op" aria-hidden />
      ) : (
        <Select
          label="Operator"
          className="cond-op"
          placeholder="Operator"
          value={f ? c.op : ""}
          options={ops.map((o) => ({
            value: o,
            label: OP_LABEL[o],
            desc: `${OP_HELP[o]}${opNote(o, f)}`,
            code: [
              ["igdb-kit", `.${o}()`],
              ["Apicalypse", opApi(o, f)],
            ],
          }))}
          onChange={(v) => {
            const op = v as Op;
            update({ op, values: noValue(op) ? [] : oneValue(op) ? c.values.slice(0, 1) : c.values });
            setTurn((n) => n + 1);
            setError(c.id, null);
          }}
        />
      )}
      <div className="vcell">
        <ValueEditor
          key={`${c.field}-${f?.endpoint ? "" : c.op}-${turn}`}
          c={c}
          onChange={(values) => update({ values, op: opFor(c.op, values) })}
          onError={onError}
        />
      </div>
      <button
        type="button"
        className="icon-btn cond-x"
        aria-label={`Remove the condition on ${c.field}`}
        onClick={(e) => {
          const add = e.currentTarget.parentElement?.parentElement?.querySelector<HTMLElement>(".add-cond");
          setTimeout(() => add?.focus(), 0);
          set((q) => ({ ...q, where: q.where.filter((x) => x.id !== c.id) }));
          setError(c.id, null);
        }}
      >
        <Close />
      </button>
    </div>
  );
}
