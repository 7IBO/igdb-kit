"use client";
import { usePathname } from "next/navigation";
import { pageOf } from "@/lib/versions";
import { PageLink } from "./page-link";
import { useReading } from "./reading";

/** The section of a page; a wrong address belongs to none, but keeps the mark of the one it starts with. */
const sectionOf = (path: string) =>
  path === "" || path === "/" ? "guides" : /^\/(guides|functions|reference|changelog)\b/.exec(path)?.[1];

/**
 * The sections: in the bar, and at the top of the menu where a phone's bar has
 * no room for them. Three fit there: the changelog is a line of the guides'
 * list, which its own page opens the menu on. The guides and the functions are
 * those of the version being read; the reference and the changelog are the
 * same for all.
 */
export function Sections({ reference, inMenu }: { reference: string; inMenu?: boolean }) {
  const { all, at: version } = useReading();
  const { base } = version;
  const section = sectionOf(pageOf(usePathname() ?? "", all));
  const at = inMenu && section === "changelog" ? "guides" : section;
  const link = (to: string, href: string, label: string) => (
    <PageLink href={href} aria-current={at === to ? "page" : undefined}>
      {label}
    </PageLink>
  );
  return (
    <nav className={inMenu ? "seg side-nav" : undefined} aria-label="Sections">
      {link("guides", `${base}/guides`, "Guides")}
      {link("functions", `${base}/functions`, "Functions")}
      {link("reference", reference, "API reference")}
      {!inMenu && link("changelog", "/changelog", "Changelog")}
    </nav>
  );
}
