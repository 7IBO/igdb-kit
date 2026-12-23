"use client";
import Link from "next/link";
import { Fragment } from "react";
import { article, singular } from "@/lib/singular";
import type { Pointed } from "./store";

/** Tables named after the first, before the others are only counted. */
const SHOWN = 2;

/**
 * Said where a field is looked for and is not there: platform_families lists
 * no platform, each platform names its family. The links ask the other table,
 * the way IGDB keeps them (23/12).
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
      <Link className="mono" href={first.href}>
        {first.table}
      </Link>{" "}
      on <span className="mono">{first.field}</span>.{others.length > 0 && " The same for "}
      {others.slice(0, SHOWN).map((p, i) => (
        <Fragment key={p.table}>
          {i > 0 && (more > 0 ? ", " : " and ")}
          <Link className="mono" href={p.href}>
            {p.table}
          </Link>
        </Fragment>
      ))}
      {others.length > 0 && (more > 0 ? ` and ${more} more.` : ".")}
    </p>
  );
}
