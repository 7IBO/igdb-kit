"use client";
import { createElement, useState } from "react";
import { usePhone } from "@/lib/phone";
import type { FieldInfo } from "@/lib/query";
import { count } from "@/lib/summary";
import { FIRST } from "./json-blocks";
import { about } from "./json-value";
import { useQ } from "./store";
import { useTip } from "./tip";

type Tree = Map<string, Tree>;

/**
 * The type of an answer, from the fields chosen, with no request. In the raw
 * view it is the shape of IGDB's JSON, the same rows without count()'s or
 * first()'s own return.
 */
export function TypeView({
  raw = false,
  children,
}: {
  raw?: boolean;
  /** What the foot offers beside the return type: the run, before there is one. */
  children?: React.ReactNode;
}) {
  const { s, field, tables } = useQ();
  const { hov, el, close } = useTip();
  const phone = usePhone();
  const [whole, setWhole] = useState(false);
  const tree: Tree = new Map();
  for (const p of s.select) {
    let t = tree;
    for (const part of p.split(".")) {
      const next: Tree = t.get(part) ?? new Map();
      t.set(part, next);
      t = next;
    }
  }
  const ts = (f: FieldInfo) => (f.type === "string" ? "string" : f.type === "boolean" ? "boolean" : "number");
  const lines: React.ReactNode[] = [];
  const pun = (t: string) => <span className="t-p">{t}</span>;
  const line = (depth: number, ...parts: React.ReactNode[]) =>
    lines.push(
      <div className="ln" key={lines.length} style={{ "--in": depth } as React.CSSProperties}>
        <span className="fold" />
        {createElement("span", null, "  ".repeat(depth), ...parts)}
      </div>,
    );
  // The description of each field opens on its name, as in the JSON view,
  // so that a line stays as short as the type it shows.
  const key = (f: FieldInfo, opt: string) => (
    <span className={f.description ? "hv-k" : undefined} {...(f.description ? hov(about(f), false) : {})}>
      <span className="t-key">{f.name}</span>
      {pun(`${opt}: `)}
    </span>
  );
  let unread = false;
  const walk = (t: Tree, at: string, depth: number) => {
    const all = tables?.[(at ? field(at)?.endpoint : s.endpoint) ?? ""];
    if (t.has("*") && !all) unread = true;
    const keys = t.has("*") ? (all ?? []).map((f) => f.name) : [...t.keys()];
    // IGDB sends the id of every row, those of a relation too: igdb-kit types it without a question.
    for (const k of ["id", ...keys.filter((x) => x !== "id")]) {
      const path = at ? `${at}.${k}` : k;
      const f = field(path);
      if (!f) {
        unread = true;
        continue;
      }
      const sub = t.get(k);
      const opt = k === "id" ? "" : "?";
      if (f.endpoint && sub?.size) {
        line(depth, key(f, opt), pun("{"));
        walk(sub, path, depth + 1);
        line(depth, pun(`}${f.array ? "[]" : ""};`));
      } else
        line(
          depth,
          key(f, opt),
          <span className="t-ty">{f.endpoint ? "number" : ts(f)}</span>,
          pun(`${f.array ? "[]" : ""};`),
        );
    }
  };
  line(0, <span className="t-kw">type </span>, <span className="t-ty">Row</span>, pun(" = {"));
  walk(tree, "", 1);
  line(0, pun("};"));
  // The fields of the page's own query are known from the start, the others once the schema is read.
  if (unread && !tables)
    return tables === null ? (
      <div className="empty">The schema did not load. Reload the page to see the type.</div>
    ) : (
      <div className="json sk-lines" role="status" aria-label="Loading the schema" />
    );
  const shape =
    s.returns === "count"
      ? raw
        ? "{ count: number }"
        : "number"
      : raw
        ? "Row[]"
        : s.returns === "first"
          ? "Row | null"
          : s.returns === "total"
            ? "{ data: Row[]; total: number; offset: number; limit: number; hasMore: boolean }"
            : "Row[]";
  const cuts = phone && lines.length > FIRST * 1.5;
  return (
    <>
      {el}
      <div className="json mono" onScroll={close}>
        {cuts && !whole ? lines.slice(0, FIRST) : lines}
      </div>
      {cuts && (
        <button type="button" className="json-more" onClick={() => setWhole(!whole)}>
          {whole ? "Show less" : `Show all ${count(lines.length)} lines`}
        </button>
      )}
      <div className="panel-foot resp-foot type-foot">
        <span className="note">
          Returns <code>{shape}</code>
        </span>
        <span className="push" />
        {children}
      </div>
    </>
  );
}
