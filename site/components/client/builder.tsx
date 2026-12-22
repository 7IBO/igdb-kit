"use client";
import { useCallback, useRef, useState } from "react";
import { type Cond, isList, noValue, OP_LABEL, type Op, oneValue, opsFor, singular } from "@/lib/query";
import { Close } from "./icons";
import { FieldMenu, RefPicker } from "./picker";
import { Seg, Stepper } from "./seg";
import { Select } from "./select";
import { useQ } from "./store";

let nextId = 100;

const SHORTCUTS: Record<string, [string, string[]][]> = {
  games: [
    [
      "Display fields",
      ["name", "cover.image_id", "first_release_date", "platforms.abbreviation", "total_rating"],
    ],
    ["Localized name", ["name", "game_localizations.name", "game_localizations.region"]],
    ["Family", ["name", "parent_game", "version_parent", "dlcs", "expansions", "remakes", "remasters"]],
  ],
};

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
    return (
      <div className="val">
        <input
          type="date"
          aria-label={`${c.field} date`}
          value={toDate(c.values[0] ?? "")}
          onChange={(e) =>
            onChange(
              e.target.value ? [String(Math.floor(Date.parse(`${e.target.value}T00:00:00Z`) / 1000))] : [],
            )
          }
        />
      </div>
    );
  }
  if ((f.type === "number" || f.type === "integer") && !isList(c.op)) {
    return (
      <Stepper
        label={c.field}
        value={Number(c.values[0] ?? 0)}
        min={-Infinity}
        decimals={f.type === "number"}
        step={f.name.includes("rating") && !f.name.includes("count") ? 5 : 1}
        onChange={(n) => onChange([String(n)])}
      />
    );
  }
  // A link to a table igdb-kit ships no names for takes ids, checked as
  // numbers, never free text.
  const ids = Boolean(f.endpoint) || (isList(c.op) && (f.type === "integer" || f.type === "number"));
  return (
    <div className="val">
      <input
        aria-label={`${c.field} value`}
        placeholder={ids ? (isList(c.op) ? "ids, separated by commas" : "an id") : "value"}
        inputMode={ids ? "numeric" : undefined}
        defaultValue={c.values.join(", ")}
        onChange={(e) => {
          const list =
            ids || isList(c.op)
              ? e.target.value
                  .split(",")
                  .map((x) => x.trim())
                  .filter(Boolean)
              : [e.target.value];
          const bad = ids ? list.find((x) => !/^\d+$/.test(x)) : undefined;
          onError(
            bad
              ? `"${bad}" is not an id: ${c.field} takes the numeric ids of ${f.endpoint ?? "its rows"}`
              : null,
          );
          onChange(bad ? [] : list);
        }}
      />
    </div>
  );
}

function WhereRow({ c }: { c: Cond }) {
  const { set, fields, field, setError } = useQ();
  const f = field(c.field);
  const ops = f ? opsFor(f) : [];
  const update = (patch: Partial<Cond>) =>
    set((q) => ({ ...q, where: q.where.map((x) => (x.id === c.id ? { ...x, ...patch } : x)) }));
  const onError = useCallback((e: string | null) => setError(c.id, e), [c.id, setError]);
  return (
    <div className="where">
      <Select
        label="Field"
        mono
        value={c.field}
        options={fields
          .filter((x) => !x.deprecated)
          .map((x) => ({ value: x.name, label: x.name, hint: x.type }))}
        onChange={(v) => {
          const nf = field(v)!;
          update({ field: nf.name, op: opsFor(nf)[0], values: [] });
          setError(c.id, null);
        }}
      />
      <Select
        label="Operator"
        value={c.op}
        options={ops.map((o) => ({ value: o, label: OP_LABEL[o] }))}
        onChange={(v) => {
          const op = v as Op;
          update({ op, values: noValue(op) ? [] : oneValue(op) ? c.values.slice(0, 1) : c.values });
          setError(c.id, null);
        }}
      />
      <div className="vcell">
        <ValueEditor
          key={`${c.field}-${c.op}`}
          c={c}
          onChange={(values) => update({ values })}
          onError={onError}
        />
      </div>
      <button
        type="button"
        className="icon-btn"
        aria-label={`Remove the condition on ${c.field}`}
        onClick={() => {
          set((q) => ({ ...q, where: q.where.filter((x) => x.id !== c.id) }));
          setError(c.id, null);
        }}
      >
        <Close />
      </button>
    </div>
  );
}

export function QueryCard() {
  const { s, set, fields } = useQ();
  const [menu, setMenu] = useState(false);
  const addBtn = useRef<HTMLButtonElement>(null);
  const closeMenu = useCallback(() => {
    setMenu(false);
    addBtn.current?.focus();
  }, []);
  const sortable = fields.filter((f) => !f.array && f.type !== "relation" && !f.deprecated);
  const shortcuts = SHORTCUTS[s.endpoint] ?? [];
  const addCond = () => {
    // The next field not filtered yet, starting with the ones people filter
    // on most; it starts with the value its editor shows, so that what is on
    // screen is what the code says.
    const used = new Set(s.where.map((c) => c.field));
    const pref = ["rating", "total_rating", "first_release_date", "platforms", "genres", "game_type", "name"];
    const f =
      [...pref.map((n) => fields.find((x) => x.name === n)), ...fields].find(
        (x) => x && x.name !== "id" && !x.deprecated && !used.has(x.name),
      ) ?? fields[0];
    const op = opsFor(f)[0];
    const values =
      (f.type === "number" || f.type === "integer") && !isList(op)
        ? ["0"]
        : f.type === "boolean"
          ? ["true"]
          : [];
    set((q) => ({ ...q, where: [...q.where, { id: nextId++, field: f.name, op, values }] }));
  };
  return (
    <section className="card" aria-labelledby="q-h">
      <h2 id="q-h">Query</h2>
      <p className="sub">
        Pick fields and filters. Names and ids are checked against igdb-kit&apos;s tables as you type.
      </p>
      <div className="label">select</div>
      <div className="chips anchor">
        <span className="chip locked" title="Always returned">
          id
        </span>
        {s.select
          .filter((x) => x !== "id")
          .map((p) => (
            <span className="chip" key={p}>
              {p}
              <button
                type="button"
                aria-label={`Remove ${p}`}
                onClick={() => set((q) => ({ ...q, select: q.select.filter((x) => x !== p) }))}
              >
                <Close />
              </button>
            </span>
          ))}
        <span className="anchor">
          <button
            type="button"
            ref={addBtn}
            className="add"
            onClick={() => setMenu((m) => !m)}
            aria-expanded={menu}
            aria-haspopup="dialog"
          >
            + Add field
          </button>
          {menu && (
            <FieldMenu
              endpoint={s.endpoint}
              fields={fields}
              taken={s.select}
              anchor={addBtn}
              onClose={closeMenu}
              onPick={(p) => {
                set((q) => ({ ...q, select: q.select.includes(p) ? q.select : [...q.select, p] }));
              }}
            />
          )}
        </span>
      </div>
      {shortcuts.length > 0 && (
        <div className="shortcuts">
          Shortcuts
          {shortcuts.map(([l, list]) => (
            <button
              key={l}
              type="button"
              className="btn sm"
              onClick={() => set((q) => ({ ...q, select: list }))}
            >
              {l}
            </button>
          ))}
        </div>
      )}
      <div className="label">
        where <span>every condition must match</span>
      </div>
      {s.where.map((c) => (
        <div key={c.id}>
          <WhereRow c={c} />
        </div>
      ))}
      <button type="button" className="add" onClick={addCond}>
        + Add a condition
      </button>
      <div className="label">sort</div>
      <div className="sortrow">
        <Select
          label="Sort by"
          mono
          className="sort-sel"
          value={s.sort?.field ?? ""}
          options={[
            { value: "", label: "No sort" },
            ...sortable.map((f) => ({ value: f.name, label: f.name, hint: f.type })),
          ]}
          onChange={(v) => set((q) => ({ ...q, sort: v ? { field: v, dir: q.sort?.dir ?? "desc" } : null }))}
        />
        <Seg
          label="Direction"
          disabled={!s.sort}
          options={[
            ["desc", "Desc"],
            ["asc", "Asc"],
          ]}
          value={s.sort?.dir ?? "desc"}
          onChange={(d) => set((q) => ({ ...q, sort: q.sort ? { ...q.sort, dir: d } : null }))}
        />
      </div>
      <div className="qrow">
        <div>
          <div className="label">limit</div>
          <Stepper
            label="limit"
            value={s.limit}
            min={1}
            max={500}
            disabled={s.returns === "first" || s.returns === "count"}
            onChange={(n) => set((q) => ({ ...q, limit: n }))}
          />
        </div>
        <div>
          <div className="label">offset</div>
          <Stepper
            label="offset"
            value={s.offset}
            step={s.limit}
            disabled={s.returns === "count"}
            onChange={(n) => set((q) => ({ ...q, offset: n }))}
          />
        </div>
        <div>
          <div className="label">returns</div>
          <Seg
            label="Returns"
            options={[
              ["list", "List"],
              ["first", "First"],
              ["count", "Count"],
              ["total", "List and total"],
            ]}
            value={s.returns}
            onChange={(r) => set((q) => ({ ...q, returns: r }))}
          />
        </div>
      </div>
    </section>
  );
}
