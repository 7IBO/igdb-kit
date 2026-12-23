"use client";
import Link from "next/link";
import { Fragment } from "react";
import type { Pointed } from "./store";

const SHOWN = 2;

/**
 * Said where a field is looked for and is not there: platform_families lists
 * no platform, each platform names its family. The links ask the other table,
 * the way IGDB keeps them (23/12).
 */
export function PointsHere({
  endpoint,
  pointing,
  className,
}: {
  endpoint: string;
  pointing: Pointed[];
  className?: string;
}) {
  if (!pointing.length) return null;
  const more = pointing.length - SHOWN;
  return (
    <p className={className}>
      No field lists{" "}
      {pointing.slice(0, SHOWN).map((p, i) => (
        <Fragment key={p.table}>
          {i > 0 && (more > 0 ? ", " : " or ")}
          <Link className="mono" href={p.href}>
            {p.table}
          </Link>
        </Fragment>
      ))}
      {more > 0 && ` or ${more} more`}: they link to <span className="mono">{endpoint}</span>. Start from
      them, or read them grouped with{" "}
      <Link className="mono" href="/functions/rows#findBy">
        findBy()
      </Link>
      .
    </p>
  );
}
