"use client";
import { useEffect, useEffectEvent, useState } from "react";
import type { Value } from "@/lib/address";
import { fold } from "@/lib/fold";
import { LANGUAGES, nameIn, useNames } from "@/lib/names-in";
import { az } from "@/lib/tables";
import { Breaks } from "../breaks";
import { Clear } from "./clear";
import { CopyNames } from "./copy-names";
import { SortedBy } from "./icons";
import { PageLink } from "./page-link";
import { Seg } from "./seg";
import { Select } from "./select";
import { type EnumOf, useQ } from "./store";
import { usePartAsked } from "./use-address";

type By = EnumOf["by"];
const OPTIONS = LANGUAGES.map((l) => ({ value: l.locale, label: l.name, hint: l.locale }));
const compare = {
  key: (a: Value, b: Value) => az.compare(a.key, b.key),
  id: (a: Value, b: Value) => a.id - b.id,
};

/** The page of an enum's table opens on it. */
export function EnumCard() {
  const { of } = useQ();
  return of ? <Card of={of} /> : null;
}

/**
 * The values of an enum: the name to write, which a click copies whole, the
 * one to show in the reader's language, and the id. The row clicked is the
 * one the query beside it asks for, and the one the address names.
 */
function Card({ of }: { of: EnumOf }) {
  const { s, marked, mark, rev } = useQ();
  const { locale, texts } = useNames();
  const [sort, setSort] = useState<{ by: By; down: boolean }>({ by: of.by, down: false });
  const [text, setText] = useState("");
  const [whole, setWhole] = useState(false);
  const names = of.translated ? texts[of.table] : undefined;
  const nameOf = (v: Value) => names?.[v.id] ?? v.label;
  // On the table's own rows, no value is asked for: a click copies, and
  // leaves the reader's query as it is.
  const asks = of.uses.some((u) => u.endpoint === s.endpoint);
  const said = of.values.find((v) => v.id === marked[0]) ?? of.values.find((v) => v.id === of.first[0]);
  const sample = said ?? (of.values[0] as Value);

  // A long list opens on its most used values, after the one asked for when
  // it is another. The rest is in the page, hidden: a search engine reads it.
  const long = of.first.length > 0;
  const w = fold(text);
  const place = (v: Value) => {
    const all = [v.key, nameOf(v), v.label, v.also ?? "", String(v.id)].map(fold);
    if (all.some((t) => t.startsWith(w))) return 0;
    if (all.some((t) => t.includes(` ${w}`))) return 1;
    return all.some((t) => t.includes(w)) ? 2 : -1;
  };
  const sorted = of.values.toSorted((a, b) => compare[sort.by](a, b) * (sort.down ? -1 : 1));
  const head = [...marked.filter((id) => !of.first.includes(id)), ...of.first];
  const short = long && !whole && !w;
  const shown = w
    ? [0, 1, 2].flatMap((n) => sorted.filter((v) => place(v) === n))
    : short
      ? head.flatMap((id) => of.values.find((v) => v.id === id) ?? [])
      : sorted;
  const rows = short ? [...shown, ...of.values.filter((v) => !shown.includes(v))] : shown;
  // A value asked for from elsewhere is shown past the words typed here: an address brings another
  // query, a link to the value already asked for brings none.
  const reveal = useEffectEvent(() => {
    if (marked.some((id) => !shown.some((v) => v.id === id))) setText("");
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: another query took the place of the form's
  useEffect(() => reveal(), [rev]);
  usePartAsked((part) => {
    if (of.values.some((v) => v.key === part)) setText("");
  });

  const title = (column: By, name: string) => {
    if (short || w) return <th>{name}</th>;
    const on = sort.by === column;
    return (
      <th aria-sort={on ? (sort.down ? "descending" : "ascending") : undefined}>
        <button
          type="button"
          className="values-by"
          onClick={() => setSort({ by: column, down: on && !sort.down })}
        >
          {name}
          <SortedBy way={on ? (sort.down ? "down" : "up") : undefined} />
        </button>
      </th>
    );
  };
  return (
    <section className="card enum" aria-labelledby="enum">
      {/* Kept in view while the list scrolls: it says which list it is, and the value asked for. */}
      <div className="enum-top">
        <div className="enum-head">
          <h2 id="enum">
            <span className="mono">
              <Breaks>{of.name}</Breaks>
            </span>{" "}
            enum
          </h2>
          <PageLink href="/reference/enums">All enums</PageLink>
        </div>
        <p className="sub">
          Write{" "}
          <code className="mono">
            <Breaks>{`${of.name}.${sample.key}`}</Breaks>
          </code>
          , <span className="whitespace-nowrap">igdb-kit</span> sends {sample.id}.
        </p>
      </div>
      {long && (
        <div className="fhead">
          <span className="clear-in">
            <input
              className="ctl"
              placeholder={`Find among ${of.values.length}`}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label={`Find a value of ${of.name}`}
            />
            <Clear of={text} onClear={() => setText("")} />
          </span>
          <Seg
            label="Show"
            options={[
              ["most", "Most used"],
              ["all", "All"],
            ]}
            value={whole ? "all" : "most"}
            onChange={(v) => {
              setWhole(v === "all");
              setText("");
            }}
          />
        </div>
      )}
      <CopyNames>
        <table className="values" data-asks={asks ? "" : undefined}>
          <thead>
            <tr>
              {title("key", "Enum")}
              <th>
                {of.translated ? (
                  <Select
                    label="Language of the names"
                    className="relative inline-flex h-5 w-auto max-w-full justify-start gap-1 rounded-sm bg-transparent p-0 text-[13px] text-muted-foreground shadow-none before:absolute before:-inset-1.5 hover:text-foreground hover:shadow-none"
                    value={locale}
                    options={OPTIONS}
                    onChange={nameIn}
                  />
                ) : (
                  "Name"
                )}
              </th>
              {title("id", "Id")}
            </tr>
          </thead>
          <tbody>
            {rows.map((v, i) => (
              // biome-ignore lint/a11y/useKeyWithClickEvents: the name's button is the row's, and its Enter arrives here as a click
              <tr
                key={v.id}
                id={v.key}
                hidden={i >= shown.length}
                aria-current={marked.includes(v.id) ? "true" : undefined}
                onClick={asks ? () => mark(v.id) : undefined}
              >
                <td>
                  <button
                    type="button"
                    data-copy={`${of.name}.${v.key}`}
                    aria-label={`Copy ${of.name}.${v.key}`}
                  >
                    <code>
                      <Breaks>{v.key}</Breaks>
                    </code>
                  </button>
                </td>
                <td lang={names?.[v.id] ? locale : undefined}>
                  <Breaks>{nameOf(v)}</Breaks>
                </td>
                <td>
                  <button type="button" data-copy={String(v.id)} aria-label={`Copy the id ${v.id}`}>
                    {v.id}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CopyNames>
      {w && shown.length === 0 && <div className="empty">No value matches “{text}”.</div>}
    </section>
  );
}
