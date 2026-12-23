"use client";
import { useState } from "react";
import { LANGUAGES, nameIn, useNames } from "@/lib/names-in";
import { az } from "@/lib/tables";
import { Breaks } from "../breaks";
import { CopyNames } from "./copy-names";
import { SortedBy } from "./icons";
import { Select } from "./select";

export type Value = {
  /** As igdb-kit writes it: PlayStation5. */
  key: string;
  id: number;
  /** As a reader says it: PlayStation 5. */
  label: string;
};
export type By = "key" | "id";

const OPTIONS = LANGUAGES.map((l) => ({ value: l.locale, label: l.name, hint: l.locale }));
const compare = {
  key: (a: Value, b: Value) => az.compare(a.key, b.key),
  id: (a: Value, b: Value) => a.id - b.id,
};

/**
 * The values of an enum: the constant to write, which a click copies whole,
 * its name in the reader's language and its id. The same table on the page
 * of the enums and on the page of each table.
 */
export function Values({
  of,
  table,
  rows,
  by,
  translated,
  anchors,
}: {
  of: string;
  table: string;
  rows: Value[];
  /** The column the rows come sorted by. Without it they are a part of the enum, which nothing sorts. */
  by?: By;
  /** Whether igdb-kit names them in several languages. */
  translated: boolean;
  anchors?: boolean;
}) {
  const { locale, texts } = useNames();
  const [sort, setSort] = useState({ by, down: false });
  const up = sort.by === undefined || sort.by === by ? rows : rows.toSorted(compare[sort.by]);
  const shown = sort.down ? up.toReversed() : up;
  const names = translated ? texts[table] : undefined;
  const title = (column: By, text: string) => {
    if (!by) return <th>{text}</th>;
    const on = sort.by === column;
    return (
      <th aria-sort={on ? (sort.down ? "descending" : "ascending") : undefined}>
        <button
          type="button"
          className="values-by"
          onClick={() => setSort({ by: column, down: on && !sort.down })}
        >
          {text}
          <SortedBy way={on ? (sort.down ? "down" : "up") : undefined} />
        </button>
      </th>
    );
  };
  return (
    <CopyNames>
      <table className="values">
        <thead>
          <tr>
            {title("key", "Constant")}
            <th>
              {translated ? (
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
          {shown.map((v) => (
            <tr key={v.id} id={anchors ? `const-${v.key}` : undefined}>
              <td>
                <button type="button" data-copy={`${of}.${v.key}`} aria-label={`Copy ${of}.${v.key}`}>
                  <code>
                    <Breaks>{v.key}</Breaks>
                  </code>
                </button>
              </td>
              <td lang={names?.[v.id] ? locale : undefined}>
                <Breaks>{names?.[v.id] ?? v.label}</Breaks>
              </td>
              <td>{v.id}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </CopyNames>
  );
}
