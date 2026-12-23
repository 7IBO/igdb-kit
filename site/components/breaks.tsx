import { Fragment } from "react";
import { breaks } from "@/lib/breaks";

/** A table, a field path or an enum value, which goes to the next line between its words. */
export function Breaks({ children }: { children: string }) {
  return breaks(children).map((part, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of one name never move
    <Fragment key={i}>
      {i > 0 && <wbr />}
      {part}
    </Fragment>
  ));
}

/** A sentence, where only a name too long for a phone breaks: YouTube stays whole, an address of 60 characters does not. */
export function Words({ children }: { children: string }) {
  return children.split(/(\S{31,})/).map((part, i) => (i % 2 ? <Breaks key={part}>{part}</Breaks> : part));
}

/** Short facts on one line, "10 rows · 228 ms": a narrow box breaks between two, never inside one. */
export function Facts({ of }: { of: string[] }) {
  return of.map((fact, i) => (
    <Fragment key={fact}>
      {i > 0 && " · "}
      <span className="whitespace-nowrap">{fact}</span>
    </Fragment>
  ));
}

/**
 * Facts to look up rather than read: a label, then its value, one to a line.
 * A bubble said them in five sentences, and nothing led the eye to the one
 * that had changed (23/12). A line with no label carries on the one above.
 */
export function Sheet({ of }: { of: ([string, React.ReactNode] | null | false | undefined)[] }) {
  return (
    <span className="kv">
      {of.map((row, i) =>
        row ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: the lines of one sheet never move
          <Fragment key={i}>
            <span className="kv-k">{row[0]}</span>
            <span className="kv-v">{row[1]}</span>
          </Fragment>
        ) : null,
      )}
    </span>
  );
}
