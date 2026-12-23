"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { type RefRow, type Result, refTables, rowLabel } from "@/lib/engine";
import type { Exchange } from "@/lib/exchanges";
import { type ConstOf, type Consts, constsOf, type FieldInfo, type QueryState } from "@/lib/query";

type Ctx = {
  s: QueryState;
  set: (fn: (s: QueryState) => QueryState) => void;
  fields: FieldInfo[];
  field: (n: string) => FieldInfo | undefined;
  refs: Record<string, RefRow[]> | null;
  first: Result;
  constOf: ConstOf;
  busy: boolean;
  setBusy: (b: boolean) => void;
  /** The name igdb-kit's named() takes for an id of a linked table, or null. */
  label: (endpoint: string, id: number) => string | null;
  ran: number;
  run: () => void;
  errors: Record<number, string | null>;
  setError: (id: number, e: string | null) => void;
  /** The code tab: the answer follows it (igdb-kit's return, or IGDB's raw body). */
  tab: Tab;
  setTab: (t: Tab) => void;
  /** The answer shown: what igdb-kit returns, or what IGDB's API sends. Choosing a code tab picks it too. */
  src: Src;
  setSrc: (s: Src) => void;
  lastRun: LastRun | null;
  setLastRun: (r: LastRun | null) => void;
};
export type Src = "kit" | "raw";
export type Tab = "kit" | "apicalypse" | "curl" | "fetch";
const C = createContext<Ctx | null>(null);
export const useQ = () => useContext(C)!;

// Tables igdb-kit names by "name" (and a platform by its abbreviation).
import { NAMED } from "@/lib/named";

export type { Consts };
export { NAMED };
export type LastRun = { for: string; sent: Exchange[] };

export function Provider({
  initial,
  first,
  consts,
  fields,
  children,
}: {
  initial: QueryState;
  first: Result;
  consts: Consts;
  fields: FieldInfo[];
  children: React.ReactNode;
}) {
  const [s, setS] = useState(initial);
  const [refs, setRefs] = useState<Record<string, RefRow[]> | null>(null);
  const [ran, setRan] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<number, string | null>>({});
  const [tab, setTabState] = useState<Tab>("kit");
  const [src, setSrcState] = useState<Src>("kit");
  // The requests the last Try it sent, and the query they were for: the code
  // tabs show them when that query is still the one on screen.
  const [lastRun, setLastRun] = useState<LastRun | null>(null);
  // The code and the answer beside it speak of the same thing: igdb-kit's
  // code with igdb-kit's answer, a raw tab with IGDB's, whichever is chosen.
  const setTab = useCallback((t: Tab) => {
    setTabState(t);
    setSrcState(t === "kit" ? "kit" : "raw");
  }, []);
  const setSrc = useCallback((v: Src) => {
    setSrcState(v);
    setTabState((t) => (v === "kit" ? "kit" : t === "kit" ? "apicalypse" : t));
  }, []);
  const setError = useCallback(
    (id: number, e: string | null) => setErrors((x) => (x[id] === e ? x : { ...x, [id]: e })),
    [],
  );
  useEffect(() => {
    refTables().then(setRefs);
  }, []);
  // The query lives in the address (?q=), so a query can be shared, kept in
  // a ticket, or found again after a reload. The page's own query leaves the
  // address bare. Next's history state is kept, or its router loses the page.
  const [read, setRead] = useState(false);
  useEffect(() => {
    try {
      const q = new URLSearchParams(location.search).get("q");
      const got = q ? (JSON.parse(q) as Partial<QueryState>) : null;
      if (got && typeof got === "object")
        setS({
          ...initial,
          ...got,
          endpoint: initial.endpoint,
          select: Array.isArray(got.select) ? got.select : initial.select,
          where: Array.isArray(got.where)
            ? got.where.map((c, i) => ({ ...c, id: i + 1, values: Array.isArray(c.values) ? c.values : [] }))
            : initial.where,
        });
    } catch {}
    setRead(true);
  }, [initial]);
  useEffect(() => {
    if (!read) return;
    const url = new URL(location.href);
    // Only what differs from the page's query, conditions without their
    // inner ids and without the ones still empty: a short address.
    const diff: Record<string, unknown> = {};
    for (const k of Object.keys(s) as (keyof QueryState)[])
      if (k !== "endpoint" && JSON.stringify(s[k]) !== JSON.stringify(initial[k])) diff[k] = s[k];
    if (diff.where)
      diff.where = s.where
        .filter((c) => c.field && (c.values.length || ["isNull", "notNull"].includes(c.op)))
        .map(({ id: _id, ...c }) => c);
    if (Object.keys(diff).length) url.searchParams.set("q", JSON.stringify(diff));
    else url.searchParams.delete("q");
    if (url.href !== location.href) history.replaceState(history.state, "", url);
  }, [s, initial, read]);
  const value = useMemo<Ctx>(() => {
    const field = (n: string) => fields.find((f) => f.name === n);
    const label = (endpoint: string, id: number) => {
      const r = refs?.[endpoint]?.find((x) => x.id === id);
      return r ? rowLabel(r) : null;
    };
    const constOf = constsOf(consts, field);
    return {
      s,
      first,
      constOf,
      set: setS,
      fields,
      field,
      refs,
      label,
      ran,
      run: () => setRan((n) => n + 1),
      busy,
      setBusy,
      errors,
      setError,
      tab,
      setTab,
      src,
      setSrc,
      lastRun,
      setLastRun,
    };
  }, [s, first, consts, fields, refs, ran, busy, errors, setError, tab, setTab, src, setSrc, lastRun]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
