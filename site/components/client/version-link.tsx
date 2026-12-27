"use client";
import { PageLink } from "./page-link";
import { Prose } from "./prose";
import { useReading } from "./reading";

/** A link of a page told once for every version: a guide or a function opens in the version being read. */
export function VersionLink({ href, ...rest }: React.ComponentProps<typeof PageLink>) {
  const { hrefOf } = useReading();
  return <PageLink href={hrefOf(href)} {...rest} />;
}

/** The text of such a page, whose links do the same. */
export function VersionProse({ html }: { html: string }) {
  const { hrefOf } = useReading();
  return <Prose html={html.replace(/(?<=<a\b[^>]* href=")\/[^"]*/g, (href) => hrefOf(href))} />;
}
