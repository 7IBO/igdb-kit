"use client";
import Link from "next/link";
import { useState } from "react";
import { counts } from "@/lib/advice";
import type { FieldInfo } from "@/lib/query";
import { Breaks } from "../breaks";
import { Clear } from "./clear";
import { PointsHere } from "./points-here";
import { Seg } from "./seg";
import { type Pointed, useQ } from "./store";
import { useTip } from "./tip";

type Group = { label: string; fields: FieldInfo[] };
const OPEN = new Set(["Main", "Release and status", "Ratings", "Images and videos", "All fields"]);

function typeOf(f: FieldInfo, hov: ReturnType<typeof useTip>["hov"]) {
  if (f.type === "relation") {
    const tip = (
      <>
        <b>{f.array ? "Ids" : "An id"}</b> until select asks for one of its fields
      </>
    );
    return (
      <>
        {f.array ? "array of " : ""}
        <Link className="tl name" href={`/reference/${f.endpoint}`} {...hov(tip, false)}>
          <Breaks>{f.endpoint as string}</Breaks>
        </Link>
      </>
    );
  }
  return `${f.array ? "array of " : ""}${f.type}`;
}

export function FieldsCard({
  endpoint,
  groups,
  total,
  counted,
  pointing,
}: {
  /** The page's table: the query may ask another, for the rows that hold a value of its enum. */
  endpoint: string;
  groups: Group[];
  total: number;
  /** The day IGDB's rows were counted: "23 December 2026". */
  counted: string;
  pointing: Pointed[];
}) {
  const { s } = useQ();
  const { hov, el } = useTip();
  const [text, setText] = useState("");
  const [only, setOnly] = useState<"all" | "sel">("all");
  const asked = s.endpoint === endpoint;
  const inSel = (n: string) =>
    asked && (n === "id" || s.select.some((p) => p === n || p.startsWith(`${n}.`)));
  const w = text.toLowerCase();
  const shown = groups
    .map((g) => ({
      ...g,
      fields: g.fields.filter(
        (f) =>
          (!w || f.name.includes(w) || f.description.toLowerCase().includes(w)) &&
          (only === "all" || !asked || inSel(f.name)),
      ),
    }))
    .filter((g) => g.fields.length);
  return (
    <section className="card" aria-labelledby="f-h" id="fields">
      {el}
      <h2 id="f-h">Fields</h2>
      <p className="sub">
        {total} fields, in IGDB&apos;s words. Shares counted on {counted}.
      </p>
      <div className="fhead">
        <span className="clear-in">
          <input
            className="ctl"
            placeholder="Filter fields and descriptions"
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label="Filter fields"
          />
          <Clear of={text} onClear={() => setText("")} />
        </span>
        {asked && (
          <Seg
            label="Show"
            options={[
              ["all", "All"],
              ["sel", "In select"],
            ]}
            value={only}
            onChange={setOnly}
          />
        )}
      </div>
      {shown.length === 0 && <div className="empty">No field matches “{text}”.</div>}
      {shown.map((g) => {
        const n = g.fields.filter((f) => inSel(f.name)).length;
        return (
          <details className="fgroup" key={g.label} open={OPEN.has(g.label) || Boolean(w) || only === "sel"}>
            <summary>
              {g.label}
              {n > 0 && <small>{n} in select</small>}
            </summary>
            <div>
              {g.fields.map((f) => (
                <div className="frow" key={f.name} id={`field-${f.name}`}>
                  <span className="n name">
                    <Breaks>{f.name}</Breaks>
                  </span>
                  <span className="ty">{typeOf(f, hov)}</span>
                  {f.name === "id" ? (
                    <span className="ty">always returned</span>
                  ) : inSel(f.name) ? (
                    <span className="ins">in select</span>
                  ) : null}
                  {f.deprecated && <span className="dep">deprecated</span>}
                  {f.description && <p>{f.description}</p>}
                  {(f.advice || counts(f, endpoint)) && (
                    <p className="fmore">
                      <Breaks>{[f.advice, counts(f, endpoint)].filter(Boolean).join(" ")}</Breaks>
                    </p>
                  )}
                </div>
              ))}
            </div>
          </details>
        );
      })}
      <PointsHere endpoint={endpoint} pointing={pointing} className="sub mt-4 mb-0" />
    </section>
  );
}
