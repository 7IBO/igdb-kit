import { Fragment } from "react";
import { breaks } from "@/lib/breaks";

/** A table, a field path or a constant, which goes to the next line between its words. */
export function Breaks({ children }: { children: string }) {
  return breaks(children).map((part, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of one name never move
    <Fragment key={i}>
      {i > 0 && <wbr />}
      {part}
    </Fragment>
  ));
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
