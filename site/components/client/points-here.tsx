"use client";
import { Fragment } from "react";
import { article, singular } from "@/lib/singular";
import { PageLink } from "./page-link";
import type { Pointed } from "./store";

/** Tables named after the first, before the others are only counted. */
const SHOWN = 2;

/**
 * Said where a field is looked for and is not there: platform_families lists
 * no platform, each platform names its family. The links ask the other table,
 * the way IGDB keeps them.
 */
export function PointsHere({
  endpoint,
  pointing: [first, ...others],
  className,
}: {
  endpoint: string;
  pointing: Pointed[];
  className?: string;
}) {
  if (!first) return null;
  const row = singular(endpoint).replace(/_/g, " ");
  const more = others.length - SHOWN;
  return (
    <p className={className}>
      From {article(row)} {row} to its {first.table.replace(/_/g, " ")}: filter{" "}
      <PageLink className="mono" href={first.href}>
        {first.table}
      </PageLink>{" "}
      on <span className="mono">{first.field}</span>.{others.length > 0 && " The same for "}
      {others.slice(0, SHOWN).map((p, i) => (
        <Fragment key={p.table}>
          {i > 0 && (more > 0 ? ", " : " and ")}
          <PageLink className="mono" href={p.href}>
            {p.table}
          </PageLink>
        </Fragment>
      ))}
      {others.length > 0 && (more > 0 ? ` and ${more} more.` : ".")}
    </p>
  );
}
