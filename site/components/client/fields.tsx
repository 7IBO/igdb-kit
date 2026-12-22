"use client";
import { IX } from "@/lib/base";
import { useState } from "react";
import type { FieldInfo } from "@/lib/query";
import { Seg } from "./seg";
import { useQ } from "./store";

type Group = { label: string; fields: FieldInfo[] };
const OPEN = new Set(["Main", "Release and status", "Ratings", "Images and videos", "All fields"]);

function typeOf(f: FieldInfo, base: string) {
  if (f.type === "relation") {
    return <>{f.array ? "array of " : ""}<a href={`${base}/reference/${f.endpoint}/${IX}`}>{f.endpoint}</a></>;
  }
  return `${f.array ? "array of " : ""}${f.type}`;
}

export function FieldsCard({ groups, base, total }: { groups: Group[]; base: string; total: number }) {
  const { s } = useQ();
  const [text, setText] = useState("");
  const [only, setOnly] = useState<"all" | "sel">("all");
  const inSel = (n: string) => n === "id" || s.select.some((p) => p === n || p.startsWith(`${n}.`));
  const w = text.toLowerCase();
  const shown = groups
    .map((g) => ({ ...g, fields: g.fields.filter((f) => (!w || f.name.includes(w) || f.description.toLowerCase().includes(w)) && (only === "all" || inSel(f.name))) }))
    .filter((g) => g.fields.length);
  return (
    <section className="card" aria-labelledby="f-h" id="fields">
      <h2 id="f-h">Fields</h2>
      <p className="sub">All {total} fields, with IGDB&apos;s own description. Fields are chosen in select, above.</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        <input className="ctl" style={{ flex: "1 1 200px", height: 32 }} placeholder="Filter fields and descriptions" value={text} onChange={(e) => setText(e.target.value)} aria-label="Filter fields" />
        <Seg label="Show" options={[["all", "All"], ["sel", "In select"]]} value={only} onChange={setOnly} />
      </div>
      {shown.length === 0 && <div className="empty">No field matches “{text}”.</div>}
      {shown.map((g) => {
        const n = g.fields.filter((f) => inSel(f.name)).length;
        return (
          <details className="fgroup" key={g.label} open={OPEN.has(g.label) || Boolean(w) || only === "sel"}>
            <summary>{g.label}{n > 0 && <small>{n} in select</small>}</summary>
            <div>
              {g.fields.map((f) => (
                <div className="frow" key={f.name} id={`field-${f.name}`}>
                  <span className="n">{f.name}</span>
                  <span className="ty">{typeOf(f, base)}</span>
                  {f.name === "id" ? <span className="ty">always returned</span> : inSel(f.name) ? <span className="ins">in select</span> : null}
                  {f.deprecated && <span className="dep">deprecated</span>}
                  {f.description && <p>{f.description}</p>}
                </div>
              ))}
            </div>
          </details>
        );
      })}
    </section>
  );
}
