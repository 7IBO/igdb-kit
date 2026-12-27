"use client";
import { Prose } from "./prose";
import { useReading } from "./reading";

/** The text of a page told once for every version: its links to a guide or a function open in the version being read. */
export function VersionProse({ html }: { html: string }) {
  const { at, hrefOf } = useReading();
  const own = html.replace(/(?<=<a\b[^>]* href=")\/[^"]*/g, (href) => hrefOf(href));
  // Written for another version, its examples have lost the tab they were on: it starts again as a whole.
  return <Prose key={at.base} html={own} />;
}
