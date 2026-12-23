"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { schema } from "@/lib/engine";
import type { FieldInfo } from "@/lib/query";
import {
  type Cond,
  isList,
  noValue,
  OP_API,
  OP_HELP,
  OP_LABEL,
  type Op,
  oneValue,
  opsFor,
  singular,
} from "@/lib/query";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Close, Plus } from "./icons";
import { FieldMenu, RefPicker } from "./picker";
import { Seg, Stepper } from "./seg";
import { Select } from "./select";
import { useQ } from "./store";
import { useTip } from "./tip";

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
        decimals={f.type === "number"}
        step={f.name.includes("rating") && !f.name.includes("count") ? 5 : 1}
        onChange={(n) => onChange([String(n)])}
      />
    );
  }
  // A link to a table igdb-kit ships no names for takes ids, checked as
  // numbers, never free text.
  // named() takes names, which igdb-kit turns into ids before sending.
  const names = c.op === "named";
  const ids =
    !names && (Boolean(f.endpoint) || (isList(c.op) && (f.type === "integer" || f.type === "number")));
  return (
    <div className="val">
      <input
        aria-label={`${c.field} value`}
        placeholder={
          names
            ? "names, separated by commas"
            : ids
              ? isList(c.op)
                ? "ids, separated by commas"
                : "an id"
              : "value"
        }
        inputMode={ids ? "numeric" : undefined}
        defaultValue={c.values.join(", ")}
        onChange={(e) => {
          const list =
            ids || names || isList(c.op)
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

/** A field's type as the menus show it: a link names its table. */
const typeHint = (f: { type: string; array: boolean; endpoint?: string }) =>
  f.endpoint ? `${f.endpoint}${f.array ? " ids" : " id"}` : `${f.type}${f.array ? "[]" : ""}`;

function WhereRow({ c }: { c: Cond }) {
  const { set, fields, field, setError } = useQ();
  const f = field(c.field);
  const ops = f ? opsFor(f) : [];
  const update = (patch: Partial<Cond>) =>
    set((q) => ({ ...q, where: q.where.map((x) => (x.id === c.id ? { ...x, ...patch } : x)) }));
  const onError = useCallback((e: string | null) => setError(c.id, e), [c.id, setError]);
  const row = useRef<HTMLDivElement>(null);
  return (
    <div className="where" ref={row}>
      <Select
        label="Field"
        mono
        placeholder="Field"
        openFirst={!c.field}
        value={c.field}
        options={fields
          .filter((x) => !x.deprecated)
          .map((x) => ({ value: x.name, label: x.name, hint: typeHint(x), desc: x.description }))}
        onChange={(v) => {
          const nf = field(v)!;
          update({ field: nf.name, op: opsFor(nf)[0], values: [] });
          setError(c.id, null);
          // Next comes the value: the list gives the focus back to its
          // button first, so the move waits for it.
          setTimeout(() => {
            const cell = row.current?.querySelector(".vcell");
            (
              cell?.querySelector<HTMLElement>("input") ?? cell?.querySelector<HTMLElement>("button")
            )?.focus();
          }, 80);
        }}
      />
      <Select
        label="Operator"
        placeholder="Operator"
        value={f ? c.op : ""}
        options={ops.map((o) => ({
          value: o,
          label: OP_LABEL[o],
          desc: `${OP_HELP[o]} igdb-kit: ${o}(). Apicalypse: ${OP_API[o]}.`,
        }))}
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

// What each line of the form does, the same for every code tab, then how
// igdb-kit and Apicalypse write it.
const ROW_HELP: Record<string, string[]> = {
  select: [
    "The fields each row brings back. id always comes.",
    '.select("name", "cover.image_id")',
    "fields name,cover.image_id;",
  ],
  where: [
    "Conditions every row must meet, all of them.",
    ".where((g) => and(g.rating.gte(80), …))",
    "where rating >= 80 & …;",
  ],
  sort: ["The order of the rows.", '.sort("rating", "desc")', "sort rating desc;"],
  limit: ["How many rows, 500 at most.", ".limit(10)", "limit 10;"],
  offset: ["How many rows to skip first.", ".offset(20)", "offset 20;"],
  returns: [
    "What comes back. List: the rows. First: one row or null. Count: the number of matches. List and total: the rows and the number of matches.",
    "await the query, .first(), .count(), .withCount()",
    "the rows; limit 1; POST /count; the rows and the x-count header",
  ],
};
const rowHelp = (k: string) => {
  const [what, kit, api] = ROW_HELP[k] ?? ["", "", ""];
  return (
    <>
      {what}
      <span className="tip-k mt-1 block">igdb-kit: {kit}</span>
      <span className="tip-k block">Apicalypse: {api}</span>
    </>
  );
};

export function QueryCard() {
  const { s, set, fields } = useQ();
  const [menu, setMenu] = useState(false);
  const sortable = fields.filter((f) => !f.array && f.type !== "relation" && !f.deprecated);
  const shortcuts = SHORTCUTS[s.endpoint] ?? [];
  const addCond = () => {
    // A new condition is a blank line that asks for its field: nothing
    // enters the query, or the code, until it is filled in.
    set((q) => ({ ...q, where: [...q.where, { id: nextId++, field: "", op: "eq", values: [] }] }));
  };
  // Each picked field says what it is on hover, as in the field menu.
  const [all, setAll] = useState<Record<string, FieldInfo[]> | null>(null);
  useEffect(() => {
    schema().then(setAll);
  }, []);
  const { hov, el } = useTip();
  // Offset and the result's shape stay folded until asked for, or while one
  // of them is set.
  const [more, setMore] = useState(s.offset > 0 || s.returns !== "list");
  const about = (p: string) => {
    let ep = s.endpoint;
    const whole = p.split(".").length > 2 ? <b className="mono block">{p}</b> : null;
    let f: FieldInfo | undefined;
    for (const part of p.split(".")) {
      if (part === "*")
        return (
          <>
            <b className="mono">{p}</b>
            <br />
            Every field of {ep}.
          </>
        );
      f = (ep === s.endpoint && f === undefined ? fields : (all?.[ep] ?? [])).find((x) => x.name === part);
      if (!f) return <b className="mono">{p}</b>;
      ep = f.endpoint ?? ep;
    }
    return (
      <>
        <span className="tip-k">
          {f?.endpoint ? `${f.endpoint} ${f.array ? "ids" : "id"}` : `${f?.type}${f?.array ? "[]" : ""}`}
        </span>
        {f?.description || "No description in IGDB's docs."}
      </>
    );
  };
  return (
    <section className="card" aria-labelledby="q-h">
      {el}
      <h2 id="q-h" className="sr">
        Query
      </h2>
      <div className="qf">
        <div className="qf-l">
          <span className="hv-k" {...hov(rowHelp("select"))}>
            select
          </span>
        </div>
        <div className="qf-c">
          <div className="chips anchor">
            <span className="chip locked" title="Always returned">
              id
            </span>
            {s.select
              .filter((x) => x !== "id")
              .map((p) => (
                <span className="chip" key={p}>
                  {/* A deep path shows its last two names; the bubble has it whole. */}
                  <span className="chip-name" {...hov(about(p))}>
                    {/* "*" is no name: franchises.games.* keeps its two names. */}
                    {p.replace(/\.\*$/, "").split(".").length > 2
                      ? `…${p
                          .split(".")
                          .slice(p.endsWith(".*") ? -3 : -2)
                          .join(".")}`
                      : p}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${p}`}
                    onClick={(e) => {
                      // The focus goes to the next chip's ×, or to "+ Field",
                      // rather than back to the top of the page.
                      const box = e.currentTarget.closest(".chips");
                      const all = [...(box?.querySelectorAll<HTMLElement>(".chip button, .add") ?? [])];
                      const next = all[all.indexOf(e.currentTarget) + 1];
                      set((q) => ({ ...q, select: q.select.filter((x) => x !== p) }));
                      setTimeout(() => next?.focus(), 0);
                    }}
                  >
                    <Close />
                  </button>
                </span>
              ))}
            <Popover open={menu} onOpenChange={setMenu}>
              <PopoverTrigger className="add">
                <Plus /> Field
              </PopoverTrigger>
              <PopoverContent
                aria-label="Add a field"
                className="flex max-h-[min(440px,var(--available-height))] w-[min(360px,calc(100vw-16px))] flex-col overflow-hidden"
              >
                <FieldMenu
                  endpoint={s.endpoint}
                  fields={fields}
                  taken={s.select}
                  onClose={() => setMenu(false)}
                  onPick={(p) => {
                    // A chosen field picked again comes out: the menu toggles, as its checks say.
                    set((q) => ({
                      ...q,
                      select: q.select.includes(p) ? q.select.filter((x) => x !== p) : [...q.select, p],
                    }));
                  }}
                />
              </PopoverContent>
            </Popover>
          </div>
          {shortcuts.length > 0 && (
            <div className="shortcuts">
              {shortcuts.map(([l, list]) => (
                <button
                  key={l}
                  type="button"
                  className="btn ghost sm"
                  onClick={() => set((q) => ({ ...q, select: list }))}
                >
                  {l}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="qf-l">
          <span className="hv-k" {...hov(rowHelp("where"))}>
            where
          </span>
        </div>
        <div
          className="qf-c"
          // The field and operator columns are as wide as the longest name
          // chosen in them, so every condition's value still starts on one line.
          style={
            {
              "--fw": `${Math.min(280, Math.max(96, 8 * Math.max(1, ...s.where.map((c) => c.field.length)) + 52))}px`,
              // A row with no field yet shows "Operator", 8 characters.
              "--opw": `${8 * Math.max(1, ...s.where.map((c) => (c.field ? OP_LABEL[c.op].length : 8))) + 56}px`,
            } as React.CSSProperties
          }
        >
          {s.where.map((c) => (
            <WhereRow key={c.id} c={c} />
          ))}
          <button type="button" className="add add-cond" onClick={addCond}>
            <Plus /> {s.where.length ? "Condition" : "Filter"}
          </button>
        </div>

        <div className="qf-l">
          <span className="hv-k" {...hov(rowHelp("sort"))}>
            sort
          </span>
        </div>
        <div className="qf-c qf-row">
          <Select
            label="Sort by"
            mono
            // As wide as the field chosen, like the fields of the conditions.
            style={{ width: Math.min(280, Math.max(96, 8 * (s.sort?.field ?? "No sort").length + 52)) }}
            value={s.sort?.field ?? ""}
            options={[
              { value: "", label: "No sort", mono: false },
              ...sortable.map((f) => ({
                value: f.name,
                label: f.name,
                hint: typeHint(f),
                desc: f.description,
              })),
            ]}
            onChange={(v) =>
              set((q) => ({ ...q, sort: v ? { field: v, dir: q.sort?.dir ?? "desc" } : null }))
            }
          />
          <Seg
            label="Direction"
            disabled={!s.sort}
            options={[
              ["asc", "Asc"],
              ["desc", "Desc"],
            ]}
            value={s.sort?.dir ?? "desc"}
            onChange={(d) => set((q) => ({ ...q, sort: q.sort ? { ...q.sort, dir: d } : null }))}
          />
        </div>

        <div className="qf-l">
          <span className="hv-k" {...hov(rowHelp("limit"))}>
            limit
          </span>
        </div>
        <div className="qf-c qf-row">
          <Stepper
            label="limit"
            value={s.limit}
            min={1}
            max={500}
            disabled={s.returns === "first" || s.returns === "count"}
            onChange={(n) => set((q) => ({ ...q, limit: n }))}
          />
          {!more && (
            <button
              type="button"
              className="btn ghost sm qf-more"
              onClick={() => setMore(true)}
              aria-expanded={false}
            >
              Offset and result shape
            </button>
          )}
        </div>

        {more && (
          <>
            <div className="qf-l">
              <span className="hv-k" {...hov(rowHelp("offset"))}>
                offset
              </span>
            </div>
            <div className="qf-c">
              <Stepper
                label="offset"
                value={s.offset}
                step={s.limit}
                disabled={s.returns === "count"}
                onChange={(n) => set((q) => ({ ...q, offset: n }))}
              />
            </div>
            <div className="qf-l">
              <span className="hv-k" {...hov(rowHelp("returns"))}>
                returns
              </span>
            </div>
            <div className="qf-c">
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
          </>
        )}
      </div>
    </section>
  );
}
