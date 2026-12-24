"use client";
import { Fragment, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { anchorOf } from "@/lib/address";
import { counts, told } from "@/lib/advice";
import type { Held } from "@/lib/enums";
import { isShown } from "@/lib/part";
import type { FieldInfo } from "@/lib/query";
import { Breaks, Words } from "../breaks";
import { Clear } from "./clear";
import { PageLink } from "./page-link";
import { Seg } from "./seg";
import { useQ } from "./store";
import { type Hov, useTip } from "./tip";
import { useAddress, usePartAsked } from "./use-address";

type Group = { label: string; fields: FieldInfo[] };
export type FieldsOf = {
  own: Group[];
  /** The fields nearly every table has: one line, until a click. */
  shared: FieldInfo[];
  /** The short lists of values, each written in the field that holds it. */
  held: Record<string, Held>;
};
const OPEN = new Set(["Main", "Release and status", "Ratings", "Images and videos"]);
const SHARED = "Common fields";
/** Fields a reader takes in at a glance: under this many, no filter. */
const FEW = 8;

function typeOf(f: FieldInfo, hov: Hov) {
  if (f.type === "relation") {
    const tip = (
      <>
        <b>{f.array ? "Ids" : "An id"}</b> until select asks for one of its fields
      </>
    );
    return (
      <>
        {f.array ? "array of " : ""}
        <PageLink className="tl name" href={`/reference/${f.endpoint}`} {...hov(tip, false)}>
          <Breaks>{f.endpoint as string}</Breaks>
        </PageLink>
      </>
    );
  }
  if (f.type === "timestamp") return <span {...hov("Seconds since 1970, in UTC")}>timestamp</span>;
  return `${f.array ? "array of " : ""}${f.type}`;
}

/** The enum igdb-kit writes, then each of its values with IGDB's id. */
function Values({ of }: { of: Held }) {
  if ("as" in of)
    return (
      <p>
        The same values as <code className="mono">{of.as}</code>.
      </p>
    );
  return (
    <p className="vals">
      <code>
        <Breaks>{of.name}</Breaks>
      </code>
      {of.values.map(([key, id], i) => (
        <Fragment key={key}>
          {" "}
          <span className="name">
            <Breaks>{key}</Breaks> <b>{id}</b>
            {i < of.values.length - 1 && ","}
          </span>
        </Fragment>
      ))}
    </p>
  );
}

export function FieldsCard({
  endpoint,
  own,
  shared,
  held,
  counted,
}: FieldsOf & {
  /** The page's table: the query may ask another, for the rows that hold a value of its enum. */
  endpoint: string;
  /** The day IGDB's rows were counted: "23 December 2026". */
  counted: string;
}) {
  const { s } = useQ();
  const { hov, el } = useTip();
  const [text, setText] = useState("");
  const [only, setOnly] = useState<"all" | "sel">("all");
  // The groups the reader opened or closed, over those that start open.
  const [moved, setMoved] = useState<Record<string, boolean>>({});
  const isOpen = (label: string) => moved[label] ?? OPEN.has(label);
  const asked = s.endpoint === endpoint;
  const inSel = (n: string) =>
    asked && (n === "id" || s.select.some((p) => p === "*" || p === n || p.startsWith(`${n}.`)));
  const w = text.toLowerCase();
  const kept = (list: FieldInfo[]) =>
    list.filter(
      (f) =>
        (!w || f.name.includes(w) || told(f.description, f.advice).toLowerCase().includes(w)) &&
        (only === "all" || !asked || inSel(f.name)),
    );
  const groups = own.map((g) => ({ ...g, fields: kept(g.fields) })).filter((g) => g.fields.length);
  const common = kept(shared);
  const all = own.flatMap((g) => g.fields);
  const narrowed = Boolean(w) || (only === "sel" && asked);
  // The browser opens the group of the field an address names when it loads
  // the page. It does not for a link the router follows, nor past a filter.
  const last = useRef("");
  const [led, setLed] = useState<{ to: string } | null>(null);
  const lead = (to: string) => {
    last.current = to;
    const holds = (list: FieldInfo[]) => list.some((f) => `field-${f.name}` === to);
    const label = holds(shared) ? SHARED : own.find((g) => holds(g.fields))?.label;
    if (label === undefined || isShown(document.getElementById(to))) return setLed(null);
    setText("");
    setOnly("all");
    setMoved((m) => ({ ...m, [label]: true }));
    setLed({ to });
  };
  useAddress(() => {
    const to = anchorOf(location);
    if (to !== last.current) lead(to);
  });
  usePartAsked(lead);
  const start = useEffectEvent(() => lead(anchorOf(location)));
  useLayoutEffect(() => start(), []);
  // Once its group is open, and before anything is painted.
  useLayoutEffect(() => {
    if (led) document.getElementById(led.to)?.scrollIntoView();
  }, [led]);
  const row = (f: FieldInfo) => {
    const more = told(f.advice, counts(f, endpoint));
    const values = held[f.name];
    return (
      <div className="frow" key={f.name} id={`field-${f.name}`}>
        <div className="fhd">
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
        </div>
        {f.description && (
          <p>
            <Words>{f.description}</Words>
          </p>
        )}
        {more && (
          <p className="fmore">
            <Breaks>{more}</Breaks>
          </p>
        )}
        {values && <Values of={values} />}
      </div>
    );
  };
  const group = (label: string, list: FieldInfo[], note: React.ReactNode, className = "fgroup") => (
    <details
      className={className}
      // A filter shows what it keeps whatever group holds it, then leaves each as it was.
      key={narrowed ? `${label} filtered` : label}
      open={narrowed || isOpen(label)}
      onToggle={({ currentTarget: { open } }) => {
        if (!narrowed && open !== isOpen(label)) setMoved((m) => ({ ...m, [label]: open }));
      }}
    >
      <summary>
        {label} {note}
      </summary>
      <div>{list.map(row)}</div>
    </details>
  );
  return (
    <section className="card" aria-labelledby="f-h" id="fields">
      {el}
      <h2 id="f-h">Fields</h2>
      {all.length > FEW && (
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
      )}
      {groups.length + common.length === 0 && <div className="empty">No field matches “{text}”.</div>}
      {groups.map((g) => {
        if (!g.label)
          return (
            <div className="frows" key="own">
              {g.fields.map(row)}
            </div>
          );
        const n = g.fields.filter((f) => inSel(f.name)).length;
        return group(g.label, g.fields, n > 0 && <small>{n} in select</small>);
      })}
      {common.length > 0 &&
        group(SHARED, common, <small>{common.map((f) => f.name).join(", ")}</small>, "fgroup shared")}
      {all.some((f) => counts(f, endpoint)) && (
        <p className="note">Counted on IGDB&apos;s rows on {counted}.</p>
      )}
    </section>
  );
}
