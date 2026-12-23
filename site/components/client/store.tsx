"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { readCreds } from "@/lib/creds";
import type { Exchange } from "@/lib/exchanges";
import { CLOSED, fieldAt, type Schema } from "@/lib/links";
import {
  type Cond,
  type ConstOf,
  type Consts,
  checkState,
  constsOf,
  type FieldInfo,
  filled,
  KIT_FILTERS,
  type QueryState,
  valueError,
} from "@/lib/query";
import { constants, type RefRow, refTables, rowLabel, schema } from "@/lib/tables";

type Ctx = {
  s: QueryState;
  set: (fn: (s: QueryState) => QueryState) => void;
  fields: FieldInfo[];
  /** Whether IGDB searches the table by words. */
  searchable: boolean;
  /** The tables that link to this one, which has no field for them, each with its page. */
  pointing: Pointed[];
  /** A field of the table, of a table it links to ("release_dates.platform"), or one of igdb-kit's filters. */
  field: (n: string) => FieldInfo | undefined;
  refs: Record<string, RefRow[]> | null;
  constOf: ConstOf;
  /** Whether the address was read for a query. */
  read: boolean;
  /** Whether the address held a query, and it was read. */
  linked: boolean;
  /** Set when the address held a query the page could not read. */
  refused: boolean;
  busy: boolean;
  setBusy: (b: boolean) => void;
  /** The name igdb-kit's named() takes for an id of a linked table, or null. */
  label: (endpoint: string, id: number) => string | null;
  ran: number;
  run: () => void;
  /** Why the query cannot run yet: a value to fix, or a table the docs' key cannot read. */
  blocked: string | null;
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
const ON_LIST: Partial<Record<Cond["op"], Cond["op"]>> = { in: "any", notIn: "none" };
const ON_ONE: Partial<Record<Cond["op"], Cond["op"]>> = { any: "in", none: "notIn" };

export type Pointed = { table: string; href: string };
export type Src = "kit" | "raw";
export type Tab = "kit" | "apicalypse" | "curl" | "fetch";
const C = createContext<Ctx | null>(null);
/** Said where Try it would fail for sure, and after it did with the visitor's own key. */
export const CLOSED_NOTE = "Not in a free key's tier: IGDB answers 403.";
export const useQ = () => useContext(C)!;

export type { Consts };
export type LastRun = { for: string; sent: Exchange[] };

export function Provider({
  initial,
  consts,
  fields,
  searchable,
  pointing,
  children,
}: {
  initial: QueryState;
  consts: Consts;
  fields: FieldInfo[];
  searchable: boolean;
  pointing: Pointed[];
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
  // The visitor's own key may read a table the docs' key cannot.
  const [mine, setMine] = useState(false);
  useEffect(() => {
    const sync = () => setMine(Boolean(readCreds()));
    sync();
    window.addEventListener("igdb-kit-docs-key", sync);
    return () => window.removeEventListener("igdb-kit-docs-key", sync);
  }, []);
  const blocked =
    Object.values(errors).find(Boolean) ?? (CLOSED.has(initial.endpoint) && !mine ? CLOSED_NOTE : null);
  // The other tables' fields and constants, for a condition through a link.
  const [all, setAll] = useState<Schema | null>(null);
  const [allConsts, setAllConsts] = useState<Consts>(consts);
  useEffect(() => {
    refTables().then(setRefs);
    schema().then(setAll);
    constants().then((c) => c && setAllConsts((own) => ({ ...c, ...own })));
  }, []);
  // The query lives in the address (?q=), so a query can be shared, kept in
  // a ticket, or found again after a reload. The page's own query leaves the
  // address bare. Next's history state is kept, or its router loses the page.
  const [read, setRead] = useState(false);
  const [linked, setLinked] = useState(false);
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    let got: Partial<QueryState> | null = null;
    const q = new URLSearchParams(location.search).get("q");
    try {
      got = q ? (JSON.parse(q) as Partial<QueryState>) : null;
    } catch {}
    // An address cut short or edited by hand opens the page's own query, and
    // says so: the reader took that query for the one they were sent.
    // A number or a list reads as JSON and holds no query either.
    const query = got && typeof got === "object" && !Array.isArray(got);
    const state = query && checkState({ ...initial, ...got, endpoint: initial.endpoint });
    if (!state) {
      setRefused(Boolean(q));
      return setRead(true);
    }
    const open = (find: (n: string) => FieldInfo | undefined) => {
      const wrong: Record<number, string | null> = {};
      const where = state.where.map((c, i) => {
        const f = find(c.field);
        // A date is written by hand as igdb-kit takes it, 2020-01-01.
        const values = c.values.map((v) =>
          f?.type === "timestamp" && /^\d{4}-\d{2}-\d{2}/.test(v) && !Number.isNaN(Date.parse(v))
            ? String(Math.floor(Date.parse(v) / 1000))
            : v,
        );
        // A value that does not fit is left out and said: the condition
        // gone without a word, the query asked for more than the link did.
        wrong[i + 1] = values.map((v) => valueError(f, c.op, v)).find(Boolean) ?? null;
        // "in" on a list is "any", and "any" on one value is "in": written by
        // hand, the form had no name for it.
        const op = (f && (f.array ? ON_LIST : ON_ONE)[c.op]) ?? c.op;
        return { ...c, op, id: i + 1, values: values.filter((v) => !valueError(f, op, v)) };
      });
      setErrors(wrong);
      setS({ ...state, where, ...(searchable ? {} : { search: undefined }) });
      setLinked(true);
      setRead(true);
    };
    // A condition through a link needs the linked table's fields to be read.
    if (state.where.some((c) => c.field.includes(".")))
      schema().then((x) => open((n) => fieldAt(x ?? {}, initial.endpoint, n)));
    else open((n) => fields.find((f) => f.name === n));
  }, [initial, fields, searchable]);
  useEffect(() => {
    if (!read) return;
    const url = new URL(location.href);
    // Only what differs from the page's query, conditions without their
    // inner ids and without the ones still empty: a short address.
    const diff: Record<string, unknown> = {};
    for (const k of Object.keys(s) as (keyof QueryState)[])
      if (k !== "endpoint" && (s[k] || initial[k]) && JSON.stringify(s[k]) !== JSON.stringify(initial[k]))
        diff[k] = s[k] ?? "";
    if (diff.where) diff.where = s.where.filter((c) => c.field && filled(c)).map(({ id: _id, ...c }) => c);
    if (Object.keys(diff).length) url.searchParams.set("q", JSON.stringify(diff));
    else url.searchParams.delete("q");
    if (url.href !== location.href) history.replaceState(history.state, "", url);
  }, [s, initial, read]);
  const value = useMemo<Ctx>(() => {
    const field = (n: string) =>
      fields.find((f) => f.name === n) ??
      KIT_FILTERS[initial.endpoint]?.find((f) => f.name === n) ??
      (all ? fieldAt(all, initial.endpoint, n) : undefined);
    const label = (endpoint: string, id: number) => {
      const r = refs?.[endpoint]?.find((x) => x.id === id);
      return r ? rowLabel(r) : null;
    };
    const constOf = constsOf(allConsts, field);
    return {
      s,
      read,
      linked,
      refused,
      constOf,
      set: (fn) => {
        setRefused(false);
        setS(fn);
      },
      fields,
      searchable,
      pointing,
      field,
      refs,
      label,
      ran,
      run: () => setRan((n) => n + 1),
      busy,
      setBusy,
      blocked,
      setError,
      tab,
      setTab,
      src,
      setSrc,
      lastRun,
      setLastRun,
    };
  }, [
    s,
    read,
    linked,
    refused,
    allConsts,
    all,
    initial.endpoint,
    searchable,
    pointing,
    fields,
    refs,
    ran,
    busy,
    blocked,
    setError,
    tab,
    setTab,
    src,
    setSrc,
    lastRun,
  ]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
