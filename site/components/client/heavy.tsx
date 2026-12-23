"use client";
import { useEffect, useMemo, useState } from "react";
import type { Schema } from "@/lib/links";
import type { QueryState } from "@/lib/query";
import { schema } from "@/lib/tables";
import { fewer, HEAVY, lighter, weightOf } from "@/lib/weight";
import { Play } from "./icons";
import { useQ } from "./store";

/** Whole linked rows, or many rows: the only queries that can be heavy, and the only ones to load the schema for. */
const candidate = (s: QueryState) => s.limit >= 100 || s.select.some((p) => /\..*\*$/.test(p));

const mb = (n: number) => (n >= 9_500_000 ? `${Math.round(n / 1e6)}` : (n / 1e6).toFixed(1));

/** What the form's query will weigh, once it may be heavy; `always` after IGDB refused it. */
export function useWeight(always = false) {
  const { s } = useQ();
  const [all, setAll] = useState<Schema | null>(null);
  const ask = always || candidate(s);
  useEffect(() => {
    if (ask) schema().then(setAll);
  }, [ask]);
  return useMemo(() => {
    if (!ask || !all) return null;
    const bytes = weightOf(all, s);
    if (bytes < HEAVY && !always) return null;
    return { bytes, names: lighter(all, s), rows: fewer(all, s) };
  }, [ask, all, s, always]);
}

/** Whether a query is one the page warns about before it runs. */
export async function isHeavy(s: QueryState) {
  const all = candidate(s) ? await schema() : null;
  return !!all && weightOf(all, s) >= HEAVY;
}

type Weight = NonNullable<ReturnType<typeof useWeight>>;

/** The two ways to a lighter answer, one touch each: the linked rows by their names, or fewer rows. */
export function Lighter({ weight, run = false }: { weight: Weight | null; run?: boolean }) {
  const { set, run: go } = useQ();
  const use = (change: Partial<QueryState>) => {
    set((q) => ({ ...q, ...change }));
    if (run) go();
  };
  if (!weight?.names && !weight?.rows) return null;
  return (
    <>
      {weight.names && (
        <button type="button" className="btn sm" onClick={() => use({ select: weight.names as string[] })}>
          {run && <Play />} Names only
        </button>
      )}
      {weight.rows && (
        <button type="button" className="btn sm" onClick={() => use({ limit: weight.rows as number })}>
          {run && <Play />} limit {weight.rows}
        </button>
      )}
    </>
  );
}

/** Said under the code before the run, with the way out beside it. */
export function HeavyNote({ weight }: { weight: Weight }) {
  return (
    <>
      <span className="note">
        About {mb(weight.bytes)} MB on well-known rows{weight.bytes > 5_000_000 && ", IGDB stops at 10"}
      </span>
      <span className="push" />
      <Lighter weight={weight} />
    </>
  );
}
