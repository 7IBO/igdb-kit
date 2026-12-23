"use client";
import Link from "next/link";
import { useState } from "react";
import { counts } from "@/lib/advice";
import type { FieldInfo } from "@/lib/query";
import { Breaks } from "../breaks";
import { Seg } from "./seg";
import { useQ } from "./store";
import { useTip } from "./tip";

type Group = { label: string; fields: FieldInfo[] };
const OPEN = new Set(["Main", "Release and status", "Ratings", "Images and videos", "All fields"]);

function typeOf(f: FieldInfo, hov: ReturnType<typeof useTip>["hov"]) {
  if (f.type === "relation") {
    const tip = (
      <>
        <b>{f.endpoint}</b>
        <br />
        {f.array ? "Ids of rows" : "The id of a row"} in {f.endpoint}. Select {f.name}.name or another of its
        fields to get the rows themselves. Opens its reference.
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
  groups,
  total,
  counted,
}: {
  groups: Group[];
  total: number;
  /** The day IGDB's rows were counted: "23 December 2026". */
  counted: string;
}) {
  const { s } = useQ();
  const { hov, el } = useTip();
  const [text, setText] = useState("");
  const [only, setOnly] = useState<"all" | "sel">("all");
  const inSel = (n: string) => n === "id" || s.select.some((p) => p === n || p.startsWith(`${n}.`));
  const w = text.toLowerCase();
  const shown = groups
    .map((g) => ({
      ...g,
      fields: g.fields.filter(
        (f) =>
          (!w || f.name.includes(w) || f.description.toLowerCase().includes(w)) &&
          (only === "all" || inSel(f.name)),
      ),
    }))
    .filter((g) => g.fields.length);
  return (
    <section className="card" aria-labelledby="f-h" id="fields">
      {el}
      <h2 id="f-h">Fields</h2>
      <p className="sub">
        All {total} fields, with IGDB&apos;s own description. Rows were counted on {counted}. A link comes as
        ids until select asks for one of its fields: <span className="mono">genres</span> gives{" "}
        <span className="mono">[12, 31]</span>, <span className="mono">genres.name</span> gives objects.
      </p>
      <div className="fhead">
        <input
          className="ctl"
          placeholder="Filter fields and descriptions"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Filter fields"
        />
        <Seg
          label="Show"
          options={[
            ["all", "All"],
            ["sel", "In select"],
          ]}
          value={only}
          onChange={setOnly}
        />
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
                  {(f.advice || counts(f, s.endpoint)) && (
                    <p className="fmore">{[f.advice, counts(f, s.endpoint)].filter(Boolean).join(" ")}</p>
                  )}
                </div>
              ))}
            </div>
          </details>
        );
      })}
    </section>
  );
}
