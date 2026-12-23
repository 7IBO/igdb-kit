"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { type Asked, addressOf, asked, askedFor, askFor, type Use, type Value, valueAt } from "@/lib/address";
import { type ConstOf, type Consts, constsOf } from "@/lib/code";
import { readCreds } from "@/lib/creds";
import type { Exchange } from "@/lib/exchanges";
import { CLOSED, fieldAt, type Schema } from "@/lib/links";
import { KIT_FILTERS, valueError } from "@/lib/ops";
import type { Cond, FieldInfo, QueryState } from "@/lib/query";
import { constants, type RefRow, refTables, rowLabel, schema } from "@/lib/tables";

type Ctx = {
  s: QueryState;
  set: (fn: (s: QueryState) => QueryState) => void;
  /** The tables the page can ask: its own, or first the rows that hold a value of its enum. */
  endpoints: string[];
  ask: (endpoint: string) => void;
  fields: FieldInfo[];
  /** Whether IGDB searches the table by words. */
  searchable: boolean;
  /** The tables that link to this one, which has no field for them, each with its page. */
  pointing: Pointed[];
  /** A field of the table, of a table it links to ("release_dates.platform"), or one of igdb-kit's filters. */
  field: (n: string) => FieldInfo | undefined;
  refs: Record<string, RefRow[]> | null;
  constOf: ConstOf;
  /** The enum the page is about, the values its query asks for, and how to ask for another. */
  of?: EnumOf;
  marked: number[];
  mark: (id: number) => void;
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

/** A table whose rows hold an id of this one, the field that does, and its page. */
export type Pointed = { table: string; field: string; href: string };
/** A query the page opens with, and what the form needs to know of its table. */
export type Opening = {
  query: QueryState;
  fields: FieldInfo[];
  /** The fields its conditions reach through a link, known before the whole schema is read. */
  far?: Record<string, FieldInfo>;
  searchable: boolean;
  pointing: Pointed[];
};
export type EnumOf = {
  /** As igdb-kit exports it: Platform. */
  name: string;
  /** The table it is made from: platforms. */
  table: string;
  values: Value[];
  by: "key" | "id";
  /** The ids a long one shows before the others. */
  first: number[];
  translated: boolean;
  uses: Use[];
};
type Src = "kit" | "raw";
type Tab = "kit" | "apicalypse" | "curl" | "fetch";
const C = createContext<Ctx | null>(null);
/** Said where Try it would fail for sure, and after it did with the visitor's own key. */
export const CLOSED_NOTE = "Not in a free key's tier: IGDB answers 403.";
export const useQ = () => useContext(C)!;

type LastRun = { for: string; sent: Exchange[] };
type Queries = [QueryState, ...QueryState[]];

/** The browser's word that the address changed, whoever changed it. Safari has it since 26.2, Firefox since 147. */
const moves = () => (window as { navigation?: EventTarget }).navigation;

export function Provider({
  openings,
  of,
  children,
}: {
  openings: [Opening, ...Opening[]];
  of?: EnumOf;
  children: React.ReactNode;
}) {
  const queries = useMemo(() => openings.map((o) => o.query) as Queries, [openings]);
  const [s, setS] = useState(queries[0]);
  const here = openings.find((o) => o.query.endpoint === s.endpoint) ?? openings[0];
  const { fields, far, searchable, pointing } = here;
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
    Object.values(errors).find(Boolean) ?? (CLOSED.has(s.endpoint) && !mine ? CLOSED_NOTE : null);
  // The other tables' fields and enums, for a condition through a link. The
  // page's own enum is on it from the start.
  const [all, setAll] = useState<Schema | null>(null);
  const [consts, setConsts] = useState<Consts>(() =>
    of
      ? { [of.table]: { name: of.name, keys: Object.fromEntries(of.values.map((v) => [v.id, v.key])) } }
      : {},
  );
  useEffect(() => {
    refTables().then(setRefs);
    schema().then(setAll);
    constants().then((c) => c && setConsts(c));
  }, []);

  const [read, setRead] = useState(false);
  const [linked, setLinked] = useState(false);
  const [refused, setRefused] = useState(false);
  /** Shows the query of an address, once its values are known to fit their fields. */
  const open = useCallback(
    ({ s: state, linked, refused }: Asked) => {
      setLinked(linked);
      setRefused(refused);
      const table = openings.find((o) => o.query.endpoint === state.endpoint) ?? openings[0];
      if (!linked) {
        setErrors({});
        setS(state);
        return setRead(true);
      }
      const show = (find: (n: string) => FieldInfo | undefined) => {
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
        setS({ ...state, where, ...(table.searchable ? {} : { search: undefined }) });
        setRead(true);
      };
      // A condition through a link needs the linked table's fields to be read.
      if (state.where.some((c) => c.field.includes(".")))
        schema().then((x) => show((n) => fieldAt(x ?? {}, state.endpoint, n)));
      else show((n) => table.fields.find((f) => f.name === n));
    },
    [openings],
  );
  // Before the first paint, or the page showed its own query for an instant.
  useLayoutEffect(() => open(asked(new URL(location.href), queries, of)), [open, queries, of]);
  const now = useRef(s);
  now.current = s;
  /** Another query, asked for as a whole. On another table, nothing is left of the one before. */
  const change = useCallback((next: QueryState) => {
    if (next.endpoint !== now.current.endpoint) {
      setErrors({});
      setLastRun(null);
      setLinked(false);
    }
    setRefused(false);
    setS(next);
  }, []);
  // A result of the search, or a link, that leads to this same page changes
  // its address alone: Next keeps the page as it is.
  useEffect(() => {
    const look = () => {
      const url = new URL(location.href);
      if (addressOf(url, now.current, queries, of) === url.href) return;
      const value = of && valueAt(url, of);
      if (url.searchParams.has("q")) open(asked(url, queries, of));
      else if (of && value !== undefined) change(askFor(value, now.current, queries, of));
      // The address of a field, or of a part of the page, asks for no other query.
    };
    // React is still at work when the router writes the address.
    const later = () => setTimeout(look, 0);
    window.addEventListener("hashchange", later);
    window.addEventListener("popstate", later);
    moves()?.addEventListener("currententrychange", later);
    return () => {
      window.removeEventListener("hashchange", later);
      window.removeEventListener("popstate", later);
      moves()?.removeEventListener("currententrychange", later);
    };
  }, [open, change, queries, of]);
  // Next's history state is kept, or its router loses the page.
  useEffect(() => {
    if (!read) return;
    const href = addressOf(new URL(location.href), s, queries, of);
    if (href !== location.href) history.replaceState(history.state, "", href);
  }, [s, read, queries, of]);
  const value = useMemo<Ctx>(() => {
    const field = (n: string) =>
      fields.find((f) => f.name === n) ??
      far?.[n] ??
      KIT_FILTERS[s.endpoint]?.find((f) => f.name === n) ??
      (all ? fieldAt(all, s.endpoint, n) : undefined);
    const label = (endpoint: string, id: number) => {
      const r = refs?.[endpoint]?.find((x) => x.id === id);
      return r ? rowLabel(r) : null;
    };
    return {
      s,
      read,
      linked,
      refused,
      constOf: constsOf(consts, field),
      set: (fn) => {
        setRefused(false);
        setS(fn);
      },
      endpoints: queries.map((q) => q.endpoint),
      ask: (endpoint) => {
        const plain = asked(new URL(location.pathname + location.hash, location.href), queries, of).s;
        change([plain, ...queries].find((q) => q.endpoint === endpoint) ?? plain);
      },
      fields,
      searchable,
      pointing,
      field,
      refs,
      label,
      of,
      marked: askedFor(s, of),
      mark: (id) => of && change(askFor(id, s, queries, of)),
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
    consts,
    all,
    far,
    queries,
    of,
    change,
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
