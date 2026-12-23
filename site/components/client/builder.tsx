"use client";
import { useCallback, useEffect, useRef, useState } from "react";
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
import type { Cond, Op } from "@/lib/query";
import { choose, pills } from "@/lib/select";
import { singular } from "@/lib/singular";
import { Breaks } from "../breaks";
import { control } from "../ui/menu";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { FieldMenu } from "./field-menu";
import { Close, Down, Plus } from "./icons";
import { NamePicker, RefPicker } from "./picker";
import { Seg, Stepper } from "./seg";
import { Select } from "./select";
import { Snippet } from "./snippet";
import { useQ } from "./store";
import { useTip } from "./tip";

let nextId = 100;
/** A bubble on hover and focus only, for a button whose click does something else. */
const tipOf = ({ onClick: _click, tabIndex: _tab, ...rest }: ReturnType<ReturnType<typeof useTip>["hov"]>) =>
  rest;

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

/** A field's type as the menus show it: a link names its table. */
const typeHint = (f: { type: string; array: boolean; endpoint?: string }) =>
  f.type === "kit"
    ? "igdb-kit filter"
    : f.endpoint
      ? `${f.endpoint}${f.array ? " ids" : " id"}`
      : `${f.type}${f.array ? "[]" : ""}`;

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

/** The size of the popover a field menu is in. */
export const fieldMenu =
  "flex max-h-[min(440px,var(--available-height))] w-[min(360px,calc(100vw-16px))] flex-col overflow-hidden";

/** The size of the card of an id. */
export const linkCard =
  "flex max-h-[min(440px,var(--available-height))] w-[min(340px,calc(100vw-16px))] flex-col overflow-hidden";

function WhereRow({ c }: { c: Cond }) {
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

// What each line of the form does, the same for every code tab, then how
// igdb-kit and Apicalypse write it.
const both = (kit: string, api: string): [string, string][] => [
  ["igdb-kit", kit],
  ["Apicalypse", api],
];
const ROW_HELP: Record<string, [what: string, code: [string, string][]]> = {
  endpoint: ["The endpoint the rows come from.", both("igdb.games", "POST /v4/games")],
  select: [
    "The fields each row brings back. id always comes.",
    both('.select("name", "cover.image_id")', "fields name,cover.image_id;"),
  ],
  where: [
    "Conditions every row must meet, all of them.",
    both(".where((g) => and(g.rating.gte(80), …))", "where rating >= 80 & …;"),
  ],
  search: [
    "Words to look for, the best match first. searchAll() goes further: every language, mods and editions left out.",
    both('.search("zelda")', 'search "zelda";'),
  ],
  sort: ["The order of the rows.", both('.sort("rating", "desc")', "sort rating desc;")],
  limit: ["How many rows, 500 at most.", both(".limit(10)", "limit 10;")],
  offset: ["How many rows to skip first.", both(".offset(20)", "offset 20;")],
  returns: [
    "What the call gives back.",
    [
      ["List", "await query // the rows"],
      ["First", "query.first() // one row or null"],
      ["Count", "query.count() // how many match"],
      ["List and total", "query.withCount() // both"],
    ],
  ],
};
const rowHelp = (k: string) => {
  const [what, code] = ROW_HELP[k] ?? ["", []];
  return (
    <>
      {what}
      <Snippet of={code} />
    </>
  );
};

/** What the pill of an igdb-kit list holds: its fields, each by its name under the link. */
function Listed({ gives, paths, link }: { gives: string; paths: readonly string[]; link: string }) {
  return (
    <>
      {gives.replace(/^./, (c) => c.toUpperCase())}
      <span className="mono mt-1.5 block">{paths.map((p) => p.slice(link.length + 1)).join(", ")}</span>
      <span className="tip-k mt-1.5 block">Click to choose other fields of {link}.</span>
    </>
  );
}

export function QueryCard() {
  const { s, set, of, endpoints, ask, fields, field, read, refused, searchable } = useQ();
  // The field menu, open on the table's own fields ("") or on a chip's table.
  const [menu, setMenu] = useState<string | null>(null);
  const { hov, el } = useTip();
  const sortable = fields.filter((f) => !f.array && f.type !== "relation" && !f.deprecated);
  const shortcuts = SHORTCUTS[s.endpoint] ?? [];
  const addCond = () => {
    // A new condition is a blank line that asks for its field: nothing
    // enters the query, or the code, until it is filled in.
    set((q) => ({ ...q, where: [...q.where, { id: nextId++, field: "", op: "eq", values: [] }] }));
  };
  // Offset and the result's shape stay folded until asked for, or while one
  // of them is set.
  const [more, setMore] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, for the query the page opens with, not when a page turns
  useEffect(() => {
    if (read && (s.offset > 0 || s.returns !== "list")) setMore(true);
  }, [read]);
  // Each picked field says what it is on hover, as in the field menu.
  const about = (p: string) => {
    const link = p.endsWith(".*") ? field(p.slice(0, -2)) : undefined;
    const f = field(p);
    return (
      <>
        {link ? (
          `Every field of ${link.endpoint}.`
        ) : f ? (
          <>
            <span className="tip-k">{typeHint(f)}</span>
            {told(f.description, f.advice) || "No description in IGDB's docs."}
          </>
        ) : (
          p
        )}
        {/* The table a chip can change its choice in. */}
        {linkOf(p) && (
          <span className="tip-k mt-1.5 block">Click to choose other fields of {linkOf(p)}.</span>
        )}
      </>
    );
  };
  /** The link a chip is about: cover of cover.image_id, platforms of platforms. */
  const linkOf = (p: string) =>
    field(p)?.endpoint ? p : p.includes(".") ? p.slice(0, p.lastIndexOf(".")) : "";
  const chips = useRef<HTMLDivElement>(null);
  return (
    <section className="card" aria-labelledby="q-h">
      {el}
      <h2 id="q-h" className="sr">
        Query
      </h2>
      {refused && (
        <p className="err-line" role="status">
          The query in this address could not be read: it was cut short, or changed by hand. This is the
          page&apos;s own query.
        </p>
      )}
      <div className="qf">
        {of && (
          <>
            <div className="qf-l">
              <span className="hv-k" {...hov(rowHelp("endpoint"))}>
                endpoint
              </span>
            </div>
            <div className="qf-c qf-row">
              <Select
                label="Endpoint"
                mono
                style={{ width: 8 * s.endpoint.length + 52 }}
                value={s.endpoint}
                options={endpoints.map((e) => {
                  const use = of.uses.find((u) => u.endpoint === e);
                  return {
                    value: e,
                    label: e,
                    desc: use
                      ? `The rows that hold a value of ${of.name}, in ${use.field}.`
                      : "The list itself, as IGDB keeps it.",
                  };
                })}
                onChange={ask}
              />
            </div>
          </>
        )}
        {searchable && (
          <>
            <div className="qf-l">
              <span className="hv-k" {...hov(rowHelp("search"))}>
                search
              </span>
            </div>
            <div className="qf-c">
              <input
                className="ctl search-in"
                aria-label="Search words"
                placeholder={s.endpoint === "games" ? "Words of a title, as zelda" : "Words of a name"}
                maxLength={200}
                value={s.search ?? ""}
                onChange={(e) => {
                  const text = e.target.value;
                  set((q) => ({ ...q, search: text || undefined }));
                }}
              />
            </div>
          </>
        )}
        <div className="qf-l">
          <span className="hv-k" {...hov(rowHelp("select"))}>
            select
          </span>
        </div>
        <div className="qf-c">
          <div className="chips anchor" ref={chips}>
            <span className="chip locked" title="Always returned">
              id
            </span>
            {pills(s).map(({ label, paths, gives }) => {
              const [p = ""] = paths;
              // The link a list reads: involved_companies of companyFields("name").
              const link = gives ? p.slice(0, p.indexOf(".")) : linkOf(p);
              const tip = hov(gives ? <Listed gives={gives} paths={paths} link={link} /> : about(p));
              return (
                <span className="chip" key={label}>
                  {link ? (
                    <button
                      type="button"
                      className="chip-name"
                      aria-label={`${label}: choose other fields of ${link}`}
                      {...tipOf(tip)}
                      onClick={() => setMenu(link)}
                    >
                      <Breaks>{label}</Breaks>
                    </button>
                  ) : (
                    <span className="chip-name" {...tip}>
                      <Breaks>{label}</Breaks>
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={`Remove ${label}`}
                    onClick={(e) => {
                      // The focus goes to the next chip's ×, or to "+ Field",
                      // rather than back to the top of the page.
                      const box = e.currentTarget.closest(".chips");
                      const all = [
                        ...(box?.querySelectorAll<HTMLElement>(".chip button:not(.chip-name), .add") ?? []),
                      ];
                      const next = all[all.indexOf(e.currentTarget) + 1];
                      set((q) => ({ ...q, select: q.select.filter((x) => !paths.includes(x)) }));
                      setTimeout(() => next?.focus(), 0);
                    }}
                  >
                    <Close />
                  </button>
                </span>
              );
            })}
            <Popover open={menu !== null} onOpenChange={(o) => setMenu(o ? "" : null)}>
              <PopoverTrigger className="add">
                <Plus /> Field
              </PopoverTrigger>
              {/* Placed on the box: "+ Field" and the chips move as fields
                  come and go, and the menu stays still. */}
              <PopoverContent
                anchor={chips}
                title={menu ? `Fields of ${menu.split(".").pop()}` : "Add a field"}
                done="Done"
                tall
                className={fieldMenu}
              >
                {menu !== null && (
                  <FieldMenu
                    key={menu}
                    start={menu}
                    endpoint={s.endpoint}
                    fields={fields}
                    taken={s.select}
                    onClose={() => setMenu(null)}
                    // A chosen field picked again comes out: the menu toggles, as its checks say.
                    onPick={(p) => set((q) => ({ ...q, select: choose(q.select, p) }))}
                  />
                )}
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
              "--fw": `${Math.min(280, Math.max(96, 8 * Math.max(1, ...s.where.map((c) => c.field.length + (field(c.field)?.type === "kit" ? 2 : 0))) + 52))}px`,
              // A row with no field yet shows "Operator", 8 characters.
              "--opw": `${8 * Math.max(1, ...s.where.map((c) => (!c.field ? 8 : field(c.field)?.type === "kit" ? 0 : OP_LABEL[c.op].length))) + 56}px`,
            } as React.CSSProperties
          }
        >
          {s.where.map((c) => (
            <WhereRow key={c.id} c={c} />
          ))}
          <button type="button" className="add add-cond" onClick={addCond}>
            <Plus /> Condition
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
            noun="field"
            mono
            // As wide as the field chosen, like the fields of the conditions.
            style={{
              width: Math.min(
                280,
                Math.max(96, 8 * (s.search ? "Relevance" : (s.sort?.field ?? "No sort")).length + 52),
              ),
            }}
            value={s.search ? "" : (s.sort?.field ?? "")}
            options={[
              // IGDB takes no sort with search.
              { value: "", label: s.search ? "Relevance" : "No sort", mono: false },
              ...(s.search ? [] : sortable).map((f) => ({
                value: f.name,
                label: f.name,
                hint: typeHint(f),
                desc: told(f.description, f.advice),
              })),
            ]}
            onChange={(v) =>
              set((q) => ({ ...q, sort: v ? { field: v, dir: q.sort?.dir ?? "desc" } : null }))
            }
          />
          <Seg
            label="Direction"
            disabled={!s.sort || Boolean(s.search)}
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
