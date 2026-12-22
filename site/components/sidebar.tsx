import Link from "next/link";
import { BASE, HOME, IX } from "@/lib/base";
import { guideOrder } from "@/lib/md";
import { allEndpoints, mostUsed, sideGroups, title } from "@/lib/schema";
import { SideFilter } from "./client/shell";

/** The guides' menu on a page of text, the endpoints' on the reference. */
export function Sidebar({
  kind,
  active,
  guides,
}: {
  kind: "guides" | "reference";
  active: string;
  guides: { slug: string; title: string }[];
}) {
  const sorted = [...guides].sort((a, b) => guideOrder.indexOf(a.slug) - guideOrder.indexOf(b.slug));
  const link = (href: string, label: string, key: string, name = label) => (
    <Link
      key={key}
      href={href}
      data-name={name.toLowerCase()}
      aria-current={active === key ? "page" : undefined}
    >
      {label}
    </Link>
  );
  const ep = (e: string) => link(`${BASE}/reference/${e}${IX}`, title(e), `ep:${e}`, `${title(e)} ${e}`);
  return (
    <aside className="side" aria-label="Pages">
      <SideFilter />
      <h4>Start</h4>
      {link(HOME, "Getting started", "start")}
      {kind === "guides" ? (
        <>
          <h4>Guides</h4>
          {sorted.map((g) => link(`${BASE}/guides/${g.slug}${IX}`, g.title, `guide:${g.slug}`))}
          <h4>Project</h4>
          {link(`${BASE}/changelog${IX}`, "Changelog", "changelog")}
        </>
      ) : (
        <>
          <h4>Most used</h4>
          {mostUsed.filter((e) => allEndpoints.includes(e)).map(ep)}
          <h4>All endpoints</h4>
          {sideGroups.map((g) => (
            <details key={g.label} open={g.endpoints.some((e) => `ep:${e}` === active)}>
              <summary>{g.label}</summary>
              {g.endpoints.map(ep)}
            </details>
          ))}
        </>
      )}
    </aside>
  );
}
