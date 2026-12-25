"use client";
// What the panel shows in place of an answer, or under one that lacks something.
import { share } from "@/lib/advice";
import type { KitError } from "@/lib/answer";
import { openKeyMenu, readCreds } from "@/lib/creds";
import { CLOSED_NOTE } from "@/lib/links";
import type { FieldInfo } from "@/lib/query";
import { Breaks } from "../breaks";

/**
 * A field asked for and in no row: IGDB leaves out what is empty, so nothing
 * in the answer says the field was right, only that few rows have it.
 */
export function Missing({
  of,
  table,
  rows,
  onUse,
}: {
  of: FieldInfo[];
  table: string;
  rows: number;
  onUse: (from: string, to: string) => void;
}) {
  const better = of.find((f) => f.use);
  const f = better ?? (of[0] as FieldInfo);
  const names = of.slice(0, 3).map((x) => x.name);
  return (
    <div className="resp-miss">
      <p>
        {rows > 1 ? `None of these ${rows} rows has` : "This row has no"}{" "}
        <b className="mono">
          <Breaks>{names.join(", ")}</Breaks>
        </b>
        {of.length > 3 && ` and ${of.length - 3} more`}.
        {f.empty
          ? ` IGDB never fills ${of.length > 1 ? f.name : "it"}.`
          : better
            ? ` ${better.advice}`
            : f.filled &&
              of.length === 1 &&
              ` Filled on ${share(...f.filled)} of ${table.replace(/_/g, " ")}.`}
      </p>
      {better?.use && (
        <button type="button" className="btn sm" onClick={() => onUse(better.name, better.use as string)}>
          Use {better.use}
        </button>
      )}
    </div>
  );
}

// What igdb-kit threw before sending anything: the visitor's query is the
// cause, so it is said as igdb-kit says it, with its suggestions.
export function KitErrorView({ error }: { error: KitError }) {
  return (
    <div className="kit-error" role="alert">
      <p>
        <b className="mono">{error.name}</b> {error.message}
      </p>
      {error.suggestions && error.suggestions.length > 0 && (
        <p className="note">Did you mean: {error.suggestions.join(", ")}?</p>
      )}
      {error.name === "TierError" && <p className="note">{CLOSED_NOTE}</p>}
      <p className="note">
        {error.before
          ? "Nothing was sent. The Apicalypse tab shows IGDB's own answer to it."
          : "The requests sent are in the Apicalypse tab."}
      </p>
    </div>
  );
}

/** The way out of a run that the key stopped, the docs' or the reader's: the key menu, in the top bar. */
export const KeyOffer = () => (
  <button type="button" className="btn sm" onClick={openKeyMenu}>
    {readCreds() ? "Change key" : "Use my key"}
  </button>
);

// Drawn with the answer's own lines at their real size, so nothing moves
// when the answer replaces it.
export function Skeleton() {
  const w = [18, 62, 48, 70, 40, 56, 30, 12, 62, 44, 66, 38, 52, 28, 12];
  return (
    <div className="json sk-lines" aria-label="Loading the answer" role="status">
      {w.map((x, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed drawing
          key={i}
          className="sk"
          style={{
            width: `${x}%`,
            marginLeft: i === 0 || i === w.length - 1 ? 0 : i % 7 === 1 ? "2ch" : "4ch",
          }}
        />
      ))}
    </div>
  );
}
