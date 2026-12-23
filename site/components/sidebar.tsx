import Link from "next/link";
import { Fragment } from "react";
import { TOPICS } from "@/lib/functions";
import { type Guide, grouped } from "@/lib/guides";
import { allEndpoints, mostUsed, sideGroups, title } from "@/lib/schema";
import { SideFilter } from "./client/shell";

/** The guides' menu on a page of text, the topics' on the functions, the endpoints' on the reference. */
export function Sidebar({
  kind,
  active,
  guides,
}: {
  kind: "guides" | "functions" | "reference";
  active: string;
  guides: Guide[];
}) {
  const link = (href: string, label: string, key: string, name = label, here = active === key) => (
    <Link key={key} href={href} data-name={name.toLowerCase()} aria-current={here ? "page" : undefined}>
      {label}
    </Link>
  );
  const ep = (e: string) => link(`/reference/${e}`, title(e), `ep:${e}`, `${title(e)} ${e}`);
  const shortcut = (e: string) => link(`/reference/${e}`, title(e), `ep:${e}`, title(e), false);
  return (
    <aside className="side" aria-label="Pages">
      {/* The bar's three sections, where a phone has no room for them: without
          them its menu led to no table from a guide (23/12). Each opens the
          list of its pages. */}
      <nav className="side-nav" aria-label="Sections">
        <Link href="/guides" aria-current={kind === "guides" && active !== "changelog" ? "page" : undefined}>
          Guides
        </Link>
        <Link href="/functions" aria-current={kind === "functions" ? "page" : undefined}>
          Functions
        </Link>
        <Link href="/reference" aria-current={kind === "reference" ? "page" : undefined}>
          API reference
        </Link>
        <Link href="/changelog" aria-current={active === "changelog" ? "page" : undefined}>
          Changelog
        </Link>
      </nav>
      <SideFilter />
      {kind !== "guides" && (
        <>
          <h4>Start</h4>
          {link("/", "Getting started", "")}
        </>
      )}
      {kind === "guides" ? (
        <>
          {grouped(guides).map((g) => (
            <Fragment key={g.label}>
              <h4>{g.label}</h4>
              {g.guides.map((x) => link(x.path, x.title, `guide:${x.slug}`))}
            </Fragment>
          ))}
          <h4>Project</h4>
          {link("/changelog", "Changelog", "changelog")}
        </>
      ) : kind === "functions" ? (
        <>
          {link("/functions", "All functions", "functions")}
          {/* The filter finds a page by the functions it holds. */}
          {TOPICS.map((g) => (
            <Fragment key={g.label}>
              <h4>{g.label}</h4>
              {g.topics.map((t) =>
                link(
                  `/functions/${t.slug}`,
                  t.title,
                  `fn:${t.slug}`,
                  `${t.title} ${t.items.join(" ").replace(/\b[A-Z]\w+\./g, "")}`,
                ),
              )}
            </Fragment>
          ))}
        </>
      ) : (
        <>
          {link("/reference", "All endpoints", "endpoints")}
          {link("/reference/enums", "Enums", "enums", "enums constants values ids")}
          {/* Shortcuts: each is in its own group too, where the open page is marked, once and
              among its neighbours. A filter searches the groups alone. */}
          <div className="side-most">
            <h4>Most used</h4>
            {mostUsed.filter((e) => allEndpoints.includes(e)).map(shortcut)}
          </div>
          <h4>Endpoints</h4>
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
