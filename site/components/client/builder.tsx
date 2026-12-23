"use client";
import { useEffect, useState } from "react";
import { told } from "@/lib/advice";
import { OP_LABEL } from "@/lib/ops";
import { typeHint } from "@/lib/query";
import { Chosen } from "./chosen";
import { WhereRow } from "./condition";
import { Plus } from "./icons";
import { rowHelp } from "./row-help";
import { Seg, Stepper } from "./seg";
import { Select } from "./select";
import { useQ } from "./store";
import { useTip } from "./tip";

let nextId = 100;

export function QueryCard() {
  const { s, set, of, endpoints, ask, fields, field, read, refused, searchable } = useQ();
  const { hov, el } = useTip();
  const sortable = fields.filter((f) => !f.array && f.type !== "relation" && !f.deprecated);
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
  /** A line's name, which says what the line does. */
  const name = (row: string) => (
    <div className="qf-l">
      <span className="hv-k" {...hov(rowHelp(row))}>
        {row}
      </span>
    </div>
  );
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
            {name("endpoint")}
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
            {name("search")}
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
        {name("select")}
        <Chosen hov={hov} />

        {name("where")}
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

        {name("sort")}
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

        {name("limit")}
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
            {name("offset")}
            <div className="qf-c">
              <Stepper
                label="offset"
                value={s.offset}
                step={s.limit}
                disabled={s.returns === "count"}
                onChange={(n) => set((q) => ({ ...q, offset: n }))}
              />
            </div>
            {name("returns")}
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
