"use client";
import { usePathname } from "next/navigation";
import { pageOf } from "@/lib/versions";
import { PageLink } from "./page-link";
import { useReading } from "./reading";

/** The section of a page; a wrong address belongs to none, but keeps the mark of the one it starts with. */
const sectionOf = (path: string) =>
  path === "" || path === "/" ? "guides" : /^\/(guides|functions|reference|changelog)\b/.exec(path)?.[1];

/**
 * The four sections: in the bar, and at the top of the menu where a phone's
 * bar has no room for them. The guides and the functions are those of the
 * version being read; the reference and the changelog are the same for all.
 */
export function Sections({ reference, className }: { reference: string; className?: string }) {
  const { all, at: version } = useReading();
  const { base } = version;
  const at = sectionOf(pageOf(usePathname() ?? "", all));
  const link = (section: string, href: string, label: string) => (
    <PageLink href={href} aria-current={at === section ? "page" : undefined}>
      {label}
    </PageLink>
  );
  return (
    <nav className={className} aria-label="Sections">
      {link("guides", `${base}/guides`, "Guides")}
      {link("functions", `${base}/functions`, "Functions")}
      {link("reference", reference, "API reference")}
      {link("changelog", "/changelog", "Changelog")}
    </nav>
  );
}
