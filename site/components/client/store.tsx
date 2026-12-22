"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { type RefRow, type Result, refTables, rowLabel } from "@/lib/engine";
import type { Cond, ConstOf, FieldInfo, QueryState } from "@/lib/query";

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
  nameOf: (c: Cond, v: string) => string | null;
  label: (endpoint: string, id: number) => string | null;
  ran: number;
  run: () => void;
  errors: Record<number, string | null>;
  setError: (id: number, e: string | null) => void;
};
const C = createContext<Ctx | null>(null);
export const useQ = () => useContext(C)!;

// Tables igdb-kit names by "name" (and a platform by its abbreviation).
import { NAMED } from "@/lib/named";
export { NAMED };

export type Consts = Record<string, { name: string; keys: Record<string, string> }>;

export function Provider({ initial, first, consts, fields, children }: { initial: QueryState; first: Result; consts: Consts; fields: FieldInfo[]; children: React.ReactNode }) {
  const [s, setS] = useState(initial);
  const [refs, setRefs] = useState<Record<string, RefRow[]> | null>(null);
  const [ran, setRan] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<number, string | null>>({});
  const setError = useCallback((id: number, e: string | null) => setErrors((x) => (x[id] === e ? x : { ...x, [id]: e })), []);
  useEffect(() => {
    refTables().then(setRefs);
  }, []);
  const value = useMemo<Ctx>(() => {
    const field = (n: string) => fields.find((f) => f.name === n);
    const label = (endpoint: string, id: number) => {
      const r = refs?.[endpoint]?.find((x) => x.id === id);
      return r ? rowLabel(r) : null;
    };
    const nameOf = (c: Cond, v: string) => {
      const f = field(c.field);
      if (!f?.endpoint || !NAMED.has(f.endpoint)) return null;
      const r = refs?.[f.endpoint]?.find((x) => x.id === Number(v));
      if (!r) return null;
      return (typeof r.abbreviation === "string" && r.abbreviation) || (typeof r.name === "string" ? r.name : null);
    };
    const constOf: ConstOf = (f, id) => {
      const t = consts[f];
      const key = t?.keys[id];
      return t && key ? { name: t.name, key } : null;
    };
    return { s, first, constOf, set: setS, fields, field, refs, nameOf, label, ran, run: () => setRan((n) => n + 1), busy, setBusy, errors, setError };
  }, [s, first, consts, fields, refs, ran, busy, errors, setError]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
