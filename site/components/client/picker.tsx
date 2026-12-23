"use client";
import { useEffect, useState } from "react";
import { type Named, namesLike } from "@/lib/names";
import { type RefRow, rowLabel } from "@/lib/tables";
import { TokenField } from "./tokens";

const fold = (t: string) =>
  t
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase();

/** The names a row answers to, as igdb-kit matches them: name, abbreviation, the parts of "Name (ABBR)". */
function texts(r: RefRow) {
  const all = [rowLabel(r), ...(typeof r.abbreviation === "string" ? r.abbreviation.split(",") : [])].map(
    fold,
  );
  const parts = all.flatMap(
    (t) =>
      /^(.+?)\s*\((.+)\)$/
        .exec(t)
        ?.slice(1)
        .map((p) => p.trim()) ?? [],
  );
  return [...all, ...parts].filter(Boolean);
}

/** Same rule as igdb-kit's named(): a full match, then up to 5 close names that contain the text. */
export function resolve(rows: RefRow[], name: string) {
  const w = fold(name);
  const hit = rows.filter((r) => texts(r).includes(w));
  if (hit.length) return { ids: hit.map((r) => r.id), suggestions: [] as string[] };
  const suggestions = rows
    .filter((r) => texts(r).some((t) => t.includes(w)))
    .slice(0, 5)
    .map(rowLabel);
  return { ids: [] as number[], suggestions };
}

export function short(r: RefRow) {
  return (typeof r.abbreviation === "string" && r.abbreviation) || rowLabel(r);
}

/** Rows proposed at once: past that, typing one more letter is faster than reading. */
const LISTED = 30;

/** The rows of a table igdb-kit ships, chosen by name; the query holds their ids. */
export function RefPicker({
  rows,
  values,
  onChange,
  noun,
  onError,
}: {
  rows: RefRow[];
  values: string[];
  onChange: (v: string[]) => void;
  noun: string;
  onError: (e: string | null) => void;
}) {
  const [text, setText] = useState("");
  const [err, setErr] = useState<{ name: string; suggestions: string[] } | null>(null);
  const w = fold(text);
  // Names that start with the text first, then a word that does, then the rest.
  const score = (r: RefRow) => {
    const t = texts(r);
    if (t.some((x) => x.startsWith(w))) return 0;
    if (t.some((x) => x.includes(` ${w}`))) return 1;
    return 2;
  };
  const matches = rows
    .filter((r) => !w || texts(r).some((t) => t.includes(w)))
    .map((r) => ({ r, n: w ? score(r) : 0 }))
    .sort((a, b) => a.n - b.n)
    .map((x) => x.r)
    .slice(0, LISTED + values.length);
  useEffect(() => onError(err ? `No ${noun} named "${err.name}"` : null), [err, noun, onError]);
  const add = (ids: number[]) => {
    onChange([...values, ...ids.map(String).filter((id) => !values.includes(id))]);
    setText("");
    setErr(null);
  };
  return (
    <TokenField
      id={`rp-${noun.replace(/ /g, "-")}`}
      noun={noun}
      tags={values.map((v) => {
        const r = rows.find((x) => x.id === Number(v));
        return {
          value: v,
          label: r ? short(r) : v,
          title: r ? `${rowLabel(r)}, id ${v}` : `id ${v}`,
        };
      })}
      text={text}
      onText={(t) => {
        setText(t);
        setErr(null);
      }}
      choices={matches.map((r) => ({
        value: String(r.id),
        label: rowLabel(r),
        hint:
          typeof r.abbreviation === "string" && r.abbreviation !== rowLabel(r) ? r.abbreviation : undefined,
        on: values.includes(String(r.id)),
      }))}
      onAdd={(v) => add([Number(v)])}
      onRemove={(v) => onChange(values.filter((x) => x !== v))}
      onEnter={() => {
        const r = resolve(rows, text);
        if (r.ids.length) add(r.ids);
        else if (!matches.length) setErr({ name: text.trim(), suggestions: r.suggestions });
        return r.ids.length > 0;
      }}
      empty={`No ${noun} holds "${text.trim()}".`}
      // One line per name; the id, which the code uses, shows for the row
      // under the pointer or the arrows.
      foot={(c) => (
        <>
          {c.label}, id <span className="font-mono">{c.value}</span>. Enter adds it.
        </>
      )}
      error={
        err && (
          <div className="err-line" role="alert">
            No {noun} named &quot;{err.name}&quot;. Pick one from the list.
          </div>
        )
      }
    />
  );
}

/** Letters before IGDB is asked: two are in half the names. */
const ENOUGH = 3;

/**
 * Names of a table too large to ship (games, companies, series), proposed
 * by IGDB while typing. named() matches a whole name: typed by hand,
 * "Mario" finds the series Mario and never Mario Bros., with nothing said.
 */
export function NamePicker({
  endpoint,
  noun,
  values,
  onChange,
}: {
  endpoint: string;
  noun: string;
  values: string[];
  onChange: (v: string[]) => void;
}) {
  const [text, setText] = useState("");
  const [found, setFound] = useState<{ text: string; rows: Named[] | null }>({ text: "", rows: [] });
  const w = text.trim();
  useEffect(() => {
    if (w.length < ENOUGH) return;
    let off = false;
    // A pause in the typing: each read is a request to IGDB.
    const t = setTimeout(() => {
      namesLike(endpoint, w)
        .then((rows) => !off && setFound({ text: w, rows }))
        .catch(() => !off && setFound({ text: w, rows: null }));
    }, 300);
    return () => {
      off = true;
      clearTimeout(t);
    };
  }, [endpoint, w]);
  const ready = found.text === w && w.length >= ENOUGH;
  // Several rows can bear one name, and named() takes them all.
  const names = ready ? [...new Set(found.rows?.map((r) => r.name))].slice(0, LISTED) : [];
  const has = (n: string) => values.some((v) => fold(v) === fold(n));
  const add = (n: string) => {
    if (!has(n)) onChange([...values, n]);
    setText("");
  };
  return (
    <TokenField
      id={`np-${endpoint}`}
      noun={noun}
      tags={values.map((v) => ({ value: v, label: v }))}
      text={text}
      onText={setText}
      choices={names.map((n) => ({ value: n, label: n, on: has(n) }))}
      onAdd={add}
      onRemove={(v) => onChange(values.filter((x) => fold(x) !== fold(v)))}
      onEnter={() => {
        const exact = names.find((n) => fold(n) === fold(w));
        // With no list to choose from (offline, over the limit), the name is
        // taken as typed: igdb-kit says so if it finds no row.
        if (exact || (ready && found.rows === null)) add(exact ?? w);
        return Boolean(exact) || (ready && found.rows === null);
      }}
      empty={
        w.length < ENOUGH
          ? `Type ${ENOUGH} letters to see the names IGDB holds.`
          : !ready
            ? "Reading the names"
            : found.rows === null
              ? "IGDB did not answer. Press Enter to take the name as typed."
              : `IGDB has no ${noun} whose name holds "${w}".`
      }
    />
  );
}
