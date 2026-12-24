"use client";
import { usePathname } from "next/navigation";
import { PageLink } from "./page-link";

/** The section of a page; a wrong address belongs to none, but keeps the mark of the one it starts with. */
const sectionOf = (path: string | null) =>
  path === "/" ? "guides" : /^\/(guides|functions|reference|changelog)\b/.exec(path ?? "")?.[1];

/** The four sections: in the bar, and at the top of the menu where a phone's bar has no room for them. */
export function Sections({ reference, className }: { reference: string; className?: string }) {
  const path = usePathname();
  const at = sectionOf(path);
  const link = (section: string, href: string, label: string) => (
    <PageLink
      href={href}
      aria-current={at === section ? "page" : undefined}
      // Next.js does nothing for the page already open: it goes back to its top, as any link would.
      onNavigate={() => href === path && window.scrollTo(0, 0)}
    >
      {label}
    </PageLink>
  );
  return (
    <nav className={className} aria-label="Sections">
      {link("guides", "/guides", "Guides")}
      {link("functions", "/functions", "Functions")}
      {link("reference", reference, "API reference")}
      {link("changelog", "/changelog", "Changelog")}
    </nav>
  );
}
