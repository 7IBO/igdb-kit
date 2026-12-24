"use client";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { type Asked, addressOf, asked, askedFor, askFor, type Use, type Value, valueAt } from "@/lib/address";
import { type ConstOf, type Consts, constsOf } from "@/lib/code";
import { readCreds } from "@/lib/creds";
import type { Exchange } from "@/lib/exchanges";
import { CLOSED, CLOSED_NOTE, fieldAt, type Schema } from "@/lib/links";
import { KIT_FILTERS, opFor, secondsOf, valueError, valuesFor, valueText } from "@/lib/ops";
import type { FieldInfo, Op, QueryState } from "@/lib/query";
import { constants, type RefRow, refTables, rowLabel, schema } from "@/lib/tables";
import { useAddress } from "./use-address";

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
  /** The fields of every table: undefined until they are read, null once they could not be. */
  tables: Schema | null | undefined;
  /** The rows of each table with an enum, told apart in the same way. */
  refs: Record<string, RefRow[]> | null | undefined;
  constOf: ConstOf;
  /** The enum the page is about, the values its query asks for, and how to ask for another. */
  of?: EnumOf;
  marked: number[];
  mark: (id: number) => void;
  /** Raised each time another query takes the place of the form's, first the one of the address: 0 before. */
  rev: number;
  /** Whether that query came with a link, which was followed to see its answer. */
  linked: boolean;
  /** Why the page shows its own query, when the address held one it could not read. */
  refused: string | null;
  busy: boolean;
  setBusy: (b: boolean) => void;
  /** The name igdb-kit's named() takes for an id of a linked table, or null. */
  label: (endpoint: string, id: number) => string | null;
  ran: number;
  run: () => void;
  /** Why the query cannot run yet: a value to fix, or a table the docs' key cannot read. */
  blocked: string | null;
  /** What is wrong with the value of each condition, by its number. */
  errors: Errors;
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
type Errors = Record<number, string | null>;
// The operators of a list and those of one value, which a query written by hand takes for each other.
const ON_LIST: Partial<Record<Op, Op>> = { eq: "any", in: "any", ne: "none", notIn: "none" };
const ON_ONE: Partial<Record<Op, Op>> = { any: "in", none: "notIn" };

/** A table whose rows hold an id of this one, the field that does, and its page. */
export type Pointed = { table: string; field: string; href: string };
/** A query the page opens with, and what the form needs to know of its table. */
export type Opening = {
  query: QueryState;
  fields: FieldInfo[];
  /** The fields it reaches through a link, by path, known before the whole schema is read. */
  far: Record<string, FieldInfo>;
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
  /** The rows that the page's queries ask for. */
  asked: RefRow[];
  translated: boolean;
  uses: Use[];
};
type Src = "kit" | "raw";
type Tab = "kit" | "apicalypse" | "curl" | "fetch";
const C = createContext<Ctx | null>(null);
/** The code a reader last chose, igdb-kit's or the raw API's: the next pages open on it too. */
const last = { tab: "kit" as Tab };
const CUT =
  "The query in this address could not be read: it was cut short, or changed by hand. This is the page's own query.";
const OFFLINE =
  "The query in this address could not be read: the docs could not be reached. This is the page's own query: reload the page to try again.";
/** Said where Try it would fail for sure, and after it did with the visitor's own key. */
export const useQ = () => useContext(C)!;

type LastRun = { for: string; sent: Exchange[] };
type Queries = [QueryState, ...QueryState[]];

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
  const [refs, setRefs] = useState<Ctx["refs"]>();
  const [ran, setRan] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [tab, setTabState] = useState(last.tab);
  // The requests the last Try it sent, and the query they were for: the code
  // tabs show them when that query is still the one on screen.
  const [lastRun, setLastRun] = useState<LastRun | null>(null);
  // The code and the answer beside it speak of the same thing: igdb-kit's
  // code with igdb-kit's answer, a raw tab with IGDB's, whichever is chosen.
  const src: Src = tab === "kit" ? "kit" : "raw";
  const setTab = useCallback((t: Tab) => {
    last.tab = t;
    setTabState(t);
  }, []);
  const setSrc = useCallback(
    (v: Src) => setTab(v === "kit" ? "kit" : tab === "kit" ? "apicalypse" : tab),
    [setTab, tab],
  );
  const setError = useCallback(
    (id: number, e: string | null) => setErrors((x) => ((x[id] ?? null) === e ? x : { ...x, [id]: e })),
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
  const wrong = s.where.find((c) => errors[c.id]);
  const blocked = wrong
    ? `The value of ${wrong.field} is wrong: fix it in the form.`
    : CLOSED.has(s.endpoint) && !mine
      ? CLOSED_NOTE
      : null;
  // The other tables' fields and enums, for a condition through a link. The
  // page's own enum is on it from the start.
  const [all, setAll] = useState<Ctx["tables"]>();
  const [consts, setConsts] = useState<Consts>(() =>
    of
      ? { [of.table]: { name: of.name, keys: Object.fromEntries(of.values.map((v) => [v.id, v.key])) } }
      : {},
  );
  useEffect(() => {
    // Read again once the connection is back: what was read is kept, what failed is asked for.
    const load = () => {
      refTables().then(setRefs);
      schema().then(setAll);
      constants().then((c) => c && setConsts(c));
    };
    load();
    window.addEventListener("online", load);
    return () => window.removeEventListener("online", load);
  }, []);

  const [linked, setLinked] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [rev, setRev] = useState(0);
  /** Puts another query in the form, whose fields then start again. */
  const put = useCallback(
    (next: QueryState, how: { linked?: boolean; refused?: string; errors?: Errors } = {}) => {
      setS(next);
      setLinked(Boolean(how.linked));
      setRefused(how.refused ?? null);
      setErrors(how.errors ?? {});
      setRev((n) => n + 1);
    },
    [],
  );
  // The addresses opened: one that waits for the schema gives way to the next.
  const opened = useRef(0);
  /** Shows the query of an address, once its values are known to fit their fields. */
  const open = useCallback(
    ({ s: state, linked, refused }: Asked, back = false) => {
      const turn = ++opened.current;
      if (!linked) return put(state, refused ? { refused: CUT } : {});
      const table = openings.find((o) => o.query.endpoint === state.endpoint) ?? openings[0];
      const show = (find: (n: string) => FieldInfo | undefined) => {
        const errors: Errors = {};
        const where = state.where.map((c, i) => {
          const f = find(c.field);
          const op = opFor((f && (f.array ? ON_LIST : ON_ONE)[c.op]) ?? c.op, c.values);
          // A date is written by hand as igdb-kit takes it, 2020-01-01.
          const values = c.values.map((v) => {
            const at = f?.type === "timestamp" ? secondsOf(v) : null;
            return at === null ? valueText(f, op, v) : String(at);
          });
          // A value that does not fit is left out and said: the condition
          // gone without a word, the query asks for more than the link did.
          errors[i + 1] = values.map((v) => valueError(f, op, v)).find(Boolean) ?? null;
          const fit = values.map((v) => (valueError(f, op, v) ? "" : v));
          return {
            ...c,
            op,
            id: i + 1,
            values: valuesFor(f, op, op, op === "between" ? fit : fit.filter(Boolean)),
          };
        });
        put(
          { ...state, where, ...(table.searchable ? {} : { search: undefined }) },
          { linked: !back, errors },
        );
      };
      // A condition through a link needs the linked table's fields to be read.
      if (!state.where.some((c) => c.field.includes(".")))
        return show((n) => table.fields.find((f) => f.name === n));
      schema().then((x) => {
        if (turn !== opened.current) return;
        if (x) show((n) => fieldAt(x, state.endpoint, n));
        else put(openings[0].query, { refused: OFFLINE });
      });
    },
    [openings, put],
  );
  /** The query the address held when it was last read or written: the form can be ahead of it. */
  const held = useRef<string | null>(null);
  // Before the first paint, or the page shows its own query for an instant.
  // Once: a link to the page already open brings its queries again, in new objects.
  const start = useEffectEvent(() => {
    const url = new URL(location.href);
    held.current = url.searchParams.get("q");
    open(asked(url, queries, of));
  });
  useLayoutEffect(() => start(), []);
  const now = useRef(s);
  now.current = s;
  /** Another query, asked for as a whole. On another table, nothing is left of the one before. */
  const change = useCallback(
    (next: QueryState) => {
      opened.current++;
      if (next.endpoint !== now.current.endpoint) setLastRun(null);
      put(next);
    },
    [put],
  );
  const path = usePathname();
  /** Puts the query in the address. Next.js's history state is kept, or its router loses the page. */
  const write = (query: QueryState) => {
    // The reader is on their way to another page, whose address this is.
    if (location.pathname !== path) return;
    // A query that waits for the connection stays in the address, for a reload to read.
    if (refused === OFFLINE) return;
    const to = addressOf(new URL(location.href), query, queries, of);
    held.current = new URL(to).searchParams.get("q");
    if (to !== location.href) history.replaceState(history.state, "", to);
  };
  useAddress((back) => {
    const url = new URL(location.href);
    if (url.pathname !== path) return;
    const q = url.searchParams.get("q");
    // A plain link to a part of the page keeps the query the address held.
    const asks = q !== null && q !== held.current;
    held.current = q;
    if (addressOf(url, now.current, queries, of) === url.href) return;
    const value = of && valueAt(url, of);
    if (back || asks) open(asked(url, queries, of), back);
    else if (of && value !== undefined) change(askFor(value, now.current, queries, of));
    // The address of a part, or of the page alone, asks for no other query: it takes the one on screen.
    else write(now.current);
  });
  // After a pause: Safari refuses more than a hundred of these in ten seconds.
  const later = useEffectEvent(write);
  useEffect(() => {
    if (!rev) return;
    const timer = setTimeout(() => later(s), 120);
    return () => clearTimeout(timer);
  }, [s, rev]);
  const value = useMemo<Ctx>(() => {
    const field = (n: string) =>
      fields.find((f) => f.name === n) ??
      (Object.hasOwn(far, n) ? far[n] : undefined) ??
      KIT_FILTERS[s.endpoint]?.find((f) => f.name === n) ??
      (all ? fieldAt(all, s.endpoint, n) : undefined);
    const label = (endpoint: string, id: number) => {
      const rows = refs?.[endpoint] ?? (endpoint === of?.table ? of.asked : undefined);
      const r = rows?.find((x) => x.id === id);
      return r ? rowLabel(r) : null;
    };
    return {
      s,
      rev,
      linked,
      refused,
      constOf: constsOf(consts, field),
      set: (fn) => {
        setRefused(null);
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
      tables: all,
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
      errors,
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
    rev,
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
    errors,
    setError,
    tab,
    setTab,
    src,
    setSrc,
    lastRun,
  ]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
