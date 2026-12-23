"use client";
import { createElement, useEffect, useState } from "react";
import { usePhone } from "@/lib/phone";
import type { FieldInfo } from "@/lib/query";
import { count } from "@/lib/summary";
import { schema } from "@/lib/tables";
import { FIRST } from "./json-blocks";
import { about } from "./json-value";
import { useQ } from "./store";
import { useTip } from "./tip";

/**
 * The type of an answer, from the fields chosen, with no request. In the raw
 * view it is the shape of IGDB's JSON, the same rows without count()'s or
 * first()'s own return.
 */
export function TypeView({
  endpoint,
  raw = false,
  children,
}: {
  endpoint: string;
  raw?: boolean;
  /** What the foot offers beside the return type: the run, before there is one. */
  children?: React.ReactNode;
}) {
  const { s } = useQ();
  const { hov, el, close } = useTip();
  const [all, setAll] = useState<Record<string, FieldInfo[]> | null>(null);
  const [failed, setFailed] = useState(false);
  const phone = usePhone();
  const [whole, setWhole] = useState(false);
  useEffect(() => {
    schema()
      .then((x) => (x ? setAll(x) : setFailed(true)))
      .catch(() => setFailed(true));
  }, []);
  if (failed) return <div className="empty">The schema did not load. Reload the page to see the type.</div>;
  if (!all) return <div className="json sk-lines" role="status" aria-label="Loading the schema" />;
  type Tree = Map<string, Tree>;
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
  const walk = (t: Tree, ep: string, depth: number) => {
    const keys = t.has("*") ? (all[ep] ?? []).map((f) => f.name) : [...t.keys()];
    // IGDB sends the id of every row, those of a relation too: igdb-kit types it without a question.
    for (const k of ["id", ...keys.filter((x) => x !== "id")]) {
      const f = all[ep]?.find((x) => x.name === k);
      if (!f) continue;
      const sub = t.get(k);
      const opt = k === "id" ? "" : "?";
      if (f.endpoint && sub?.size) {
        line(depth, key(f, opt), pun("{"));
        walk(sub, f.endpoint, depth + 1);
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
  walk(tree, endpoint, 1);
  line(0, pun("};"));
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
