"use client";
import { useRef, useState } from "react";
import { told } from "@/lib/advice";
import { cn } from "@/lib/cn";
import {
  isList,
  joinList,
  noValue,
  OP_HELP,
  OP_LABEL,
  opApi,
  opFor,
  opNote,
  opsFor,
  splitList,
  startWith,
  valueError,
  valuesFor,
  valueText,
} from "@/lib/ops";
import { type Cond, type Op, typeHint } from "@/lib/query";
import { singular } from "@/lib/singular";
import { Breaks } from "../breaks";
import { control, fieldMenu } from "../ui/menu";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { DateInputs } from "./dates";
import { ErrorLine, saidBy } from "./error-line";
import { FieldMenu } from "./field-menu";
import { Close, Down } from "./icons";
import { NamePicker, RefPicker } from "./picker";
import { Seg, Stepper } from "./seg";
import { Select } from "./select";
import { useQ } from "./store";
import { useTip } from "./tip";

function ValueEditor({
  c,
  error,
  onChange,
  onError,
}: {
  c: Cond;
  /** The id of the line that says what is wrong with the value, while something is. */
  error?: string;
  onChange: (v: string[]) => void;
  onError: (e: string | null) => void;
}) {
  const { field, refs, of } = useQ();
  const f = field(c.field);
  if (!f || noValue(c.op)) return <div />;
  const table = f.endpoint ? refs?.[f.endpoint] : undefined;
  // Before the names are read, the page's own condition says PS5, not 167.
  const rows = table ?? (refs === undefined && f.endpoint === of?.table ? of?.asked : undefined);
  if (f.endpoint && rows) {
    return (
      <RefPicker
        rows={rows}
        whole={Boolean(table)}
        values={c.values}
        onChange={onChange}
        noun={singular(f.endpoint).replace(/_/g, " ")}
        error={error}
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
        value={c.values[0] as "true" | "false"}
        onChange={(v) => {
          onError(null);
          onChange([v]);
        }}
      />
    );
  if (f.type === "timestamp")
    return (
      <DateInputs
        name={c.field}
        values={c.values}
        two={c.op === "between"}
        error={error}
        onChange={onChange}
        onError={onError}
      />
    );
  if ((f.type === "number" || f.type === "integer") && !isList(c.op)) {
    return (
      <Stepper
        label={c.field}
        value={c.values[0] === undefined ? null : Number(c.values[0])}
        min={-Infinity}
        step={f.name.includes("rating") && !f.name.includes("count") ? 5 : 1}
        error={error}
        onChange={(n) => {
          onError(null);
          onChange([String(n)]);
        }}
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
        // A phone's keyboard of digits has no comma.
        inputMode={ids && !isList(c.op) ? "numeric" : undefined}
        defaultValue={ids || isList(c.op) ? joinList(c.values) : c.values[0]}
        onChange={(e) => {
          const typed = ids || isList(c.op) ? splitList(e.target.value) : [e.target.value];
          const list = typed.map((x) => valueText(f, c.op, x));
          const bad = list.map((x) => valueError(f, c.op, x)).find(Boolean) ?? null;
          onError(bad);
          onChange(bad ? [] : list);
        }}
        {...saidBy(error)}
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
  const { set, field, rev, errors, setError } = useQ();
  const f = field(c.field);
  const ops = f ? opsFor(f) : [];
  const update = (patch: Partial<Cond>) =>
    set((q) => ({ ...q, where: q.where.map((x) => (x.id === c.id ? { ...x, ...patch } : x)) }));
  const wrong = errors[c.id];
  const line = `cond-${c.id}-err`;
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
          update({ field: v, op, values: startWith(nf, op) });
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
            update({ op, values: valuesFor(f, c.op, op, c.values) });
            setTurn((n) => n + 1);
            setError(c.id, null);
          }}
        />
      )}
      <div className="vcell">
        <ValueEditor
          key={`${rev}-${c.field}-${f?.endpoint ? "" : c.op}-${turn}`}
          c={c}
          error={wrong ? line : undefined}
          onChange={(values) => update({ values, op: opFor(c.op, values) })}
          onError={(e) => setError(c.id, e)}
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
      {wrong && <ErrorLine id={line}>{wrong}</ErrorLine>}
    </div>
  );
}
