"use client";
import { useEffect, useState } from "react";
import { told } from "@/lib/advice";
import type { Consts } from "@/lib/code";
import type { Note } from "@/lib/explain";
import { sizeIn } from "@/lib/images";
import { beside, fieldPath, type JsonLine, rowId } from "@/lib/json-lines";
import type { FieldInfo } from "@/lib/query";
import { inCode } from "@/lib/singular";
import { constants, labelKey, type RefRow, refTables, rowLabel } from "@/lib/tables";
import { Ahead, Cover } from "./cover";
import { Snippet } from "./snippet";
import type { useTip } from "./tip";

// A guide's answers can come from several tables: their dates are told by name.
const DATE = /(_date|_at|^date|^start_time|^end_time)$/;
const fmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});
const fmtDay = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** The day of a Unix time: "17 May 2015", with the hour when it has one. */
const day = (v: number) => {
  const d = new Date(v * 1000);
  return v % 86400 === 0 ? fmtDay.format(d) : `${fmt.format(d).replace(" at ", ", ")} UTC`;
};

/**
 * The names of the reference tables' ids, with igdb-kit's enum value for each,
 * loaded once for the page: a guide has no query store.
 */
export function useNames() {
  const [refs, setRefs] = useState<Record<string, RefRow[]> | null>(null);
  const [consts, setConsts] = useState<Consts | null>(null);
  useEffect(() => {
    refTables().then(setRefs);
    constants().then(setConsts);
  }, []);
  return (endpoint: string, id: number) => {
    const r = refs?.[endpoint]?.find((x) => x.id === id);
    if (!r) return null;
    const c = consts?.[endpoint];
    return { name: rowLabel(r), by: labelKey(r), constant: c?.keys[id] ? `${c.name}.${c.keys[id]}` : null };
  };
}

/** An id of the answer chosen by the reader: where it is, the link that holds it, and all its ids. */
export type LinkAt = {
  at: Element;
  path: string;
  /** The link as select writes it: "cover.image_type". */
  field: string;
  /** The table it leads to, and the link of its own table: "covers.image_type". */
  endpoint: string;
  via: string;
  ids: number[];
  id: number | null;
};

export type Explain = (endpoint: string | undefined, field: string, v: unknown) => Note | null;

type Hov = ReturnType<typeof useTip>["hov"];

/** What an answer knows of its fields and rows, to say its names and its values. */
export type Say = {
  data: unknown;
  /** The table the rows come from, when it is one. */
  endpoint?: string;
  /** What the find box holds. */
  find: string;
  field: (endpoint: string | undefined, key: string) => FieldInfo | undefined;
  label: ReturnType<typeof useNames>;
  explain: Explain | null;
  /** The bubble of a value; an image opens beside its own, so that width, height and url stay in view. */
  hov: Hov;
  beside: Hov;
  /** Opens the card of an id. Left out where the query is fixed, as in a guide. */
  open?: (path: string, via: string, endpoint: string, ids: number[], id: number | null) => void;
};

/** A text with what the find box holds marked in it. */
function mark(find: string, t: string) {
  const i = find ? t.toLowerCase().indexOf(find.toLowerCase()) : -1;
  if (i < 0) return t;
  return (
    <>
      {t.slice(0, i)}
      <mark>{t.slice(i, i + find.length)}</mark>
      {t.slice(i + find.length)}
    </>
  );
}

/** A value underlined because its bubble says more; an id is underlined as a link, and opens its card. */
function explained(hov: Hov, key: string, text: React.ReactNode, bubble: React.ReactNode, link?: () => void) {
  const props = hov(bubble, false);
  if (!link)
    return (
      <span key={key} className="hv" {...props} tabIndex={-1}>
        {text}
      </span>
    );
  return (
    <button key={key} type="button" className="hv hv-link" {...props} tabIndex={-1} onClick={link}>
      {text}
    </button>
  );
}

/** A value of the answer. `list` holds it when it is one of several ids on a line. */
export function sayValue(say: Say, v: unknown, at: JsonLine["field"], path: string, list?: number[]) {
  const { data, endpoint, hov, open } = say;
  const f = at ? say.field(at.endpoint, at.key) : undefined;
  const note = at ? say.explain?.(at.endpoint, at.key, v) : null;
  const said = note && (
    <>
      <b>{note.title}</b>
      {note.text && <span className="block">{note.text}</span>}
      {note.code && <Snippet of={[note.code]} />}
    </>
  );
  if (typeof v === "string") {
    const s = <span className="t-s">{mark(say.find, JSON.stringify(v))}</span>;
    if (at?.key === "image_id") {
      const size = sizeIn(beside(data, path));
      return (
        <span
          className="hv"
          {...say.beside(<Cover id={v} table={at.endpoint} size={size} />, false)}
          tabIndex={-1}
        >
          {s}
          {!size && <Ahead id={v} table={at.endpoint} />}
        </span>
      );
    }
    return said ? explained(hov, path, s, said) : s;
  }
  if (typeof v !== "number") return <span className="t-k">{mark(say.find, String(v))}</span>;
  const n = <span className="t-n">{mark(say.find, String(v))}</span>;
  if (f?.endpoint) {
    // Only the reference tables are loaded with names (lib/tables).
    const row = say.label(f.endpoint, v);
    if (!row && !open) return n;
    const link = fieldPath(path);
    const own = f.endpoint === endpoint && link.includes(".") && rowId(data, path) === v;
    const code: [string, string][] = [];
    if (row?.constant) code.push(["igdb-kit", row.constant]);
    // In a guide nothing is clicked: the field to select is written.
    if (!open) code.push([row?.constant ? "" : "igdb-kit", `.select("${link}.${row?.by}")`]);
    return explained(
      hov,
      path,
      n,
      // In a bubble, not written after the number: JSON has no comments, and
      // an answer shown is the answer sent (settled on 23/12).
      <>
        <b>{row?.name ?? (own ? "This row itself" : <span className="mono">{f.endpoint}</span>)}</b>
        {open && (
          <span className="block">
            {own
              ? `Linked back from ${link.split(".").at(-2)}`
              : row
                ? "Click to add its name"
                : "Click to see it"}
          </span>
        )}
        {code.length > 0 && <Snippet of={code} />}
      </>,
      // The list holds the link, not its member: "$.0.genres" for "$.0.genres.1".
      // A row that links back to itself has nothing to open.
      open && !own
        ? () =>
            open(
              path.replace(/\.\d+$/, ""),
              `${at?.endpoint}.${at?.key}`,
              f.endpoint as string,
              list ?? [v],
              v,
            )
        : undefined,
    );
  }
  if (f ? f.type === "timestamp" : DATE.test(at?.key ?? "") && v > 100000000)
    return explained(
      hov,
      path,
      n,
      <>
        <b>{day(v)}</b>
        <Snippet of={[["igdb-kit", `toDate(${inCode(at?.endpoint, at?.key ?? "")})`]]} />
      </>,
    );
  return said ? explained(hov, path, n, said) : n;
}

/** What a field is, in the bubble of its name: "array of platforms", then its description. */
export const about = (f: FieldInfo) => (
  <>
    <b>{f.name}</b> {f.endpoint ? `${f.array ? "array of " : ""}${f.endpoint}` : f.type}
    <br />
    {told(f.description, f.advice)}
  </>
);

/** The name of a line's value, with its colon. */
export function sayKey(say: Say, l: JsonLine) {
  if (l.key === null || l.kind === "close") return null;
  const { data, endpoint, open } = say;
  const word = <span className="t-key">{mark(say.find, JSON.stringify(l.key))}</span>;
  const colon = <span className="t-p">: </span>;
  const k = (
    <>
      {word}
      {colon}
    </>
  );
  const f = say.field(l.endpoint, l.key);
  // The name opens the same card as its ids: under a finger, "5" is 8 px
  // wide, and a folded list has no id to touch.
  const ids =
    typeof l.value === "number"
      ? [l.value]
      : Array.isArray(l.value) && l.value.every((x) => typeof x === "number")
        ? (l.value as number[])
        : [];
  const itself =
    f?.endpoint === endpoint && fieldPath(l.path).includes(".") && rowId(data, l.path) === l.value;
  if (open && f?.endpoint && ids.length > 0 && !itself)
    return (
      <>
        {explained(say.hov, "key", word, about(f), () =>
          open(l.path, `${l.endpoint}.${l.key}`, f.endpoint as string, ids, null),
        )}
        {colon}
      </>
    );
  if (!f?.description) return k;
  // The field's description is in the Fields card too: no Tab stop on every
  // key, which put 55 of them between Try it and the rest.
  return <span {...say.hov(about(f), false)}>{k}</span>;
}
