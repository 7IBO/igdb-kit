"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { apart } from "@/lib/search";
// What a wrong address gets: the closest pages to what was typed (a table
// misspelt, a guide renamed), then the search.
import { PageLink } from "./page-link";
import { useReading } from "./reading";
import { searchFor } from "./search";

export function Lost({ pages }: { pages: { title: string; path: string }[] }) {
  // The page is written once, at build, for every wrong address: the address
  // itself is known in the browser only, and read any sooner React threw the
  // whole page away to draw it again.
  const typed = usePathname() ?? "";
  const { hrefOf } = useReading();
  const [path, setPath] = useState("");
  useEffect(() => setPath(typed), [typed]);
  const last = path.split("/").filter(Boolean).pop()?.toLowerCase() ?? "";
  const far = Math.max(2, Math.floor(last.length / 3));
  const near = last
    ? pages
        .map((p) => ({ p, d: apart(last, p.path.split("/").pop() ?? "", far) }))
        .filter((x) => x.d <= far)
        .sort((a, b) => a.d - b.d)
        .slice(0, 3)
        .map((x) => x.p)
    : [];
  return (
    <div className="prose lost">
      <h1>No page here</h1>
      <p>{path ? <code className="nb">{path}</code> : "This address"} is not a page of the igdb-kit docs.</p>
      {near.length > 0 && (
        <>
          <p>Were you looking for:</p>
          <ul>
            {near.map((p) => (
              <li key={p.path}>
                <PageLink href={hrefOf(p.path)}>{p.title}</PageLink>
              </li>
            ))}
          </ul>
        </>
      )}
      <p>
        <button type="button" className="link-btn" onClick={() => searchFor(last.replace(/[-_]/g, " "))}>
          Search the docs{last && <> for “{last.replace(/[-_]/g, " ")}”</>}
        </button>
        , or start from <PageLink href={hrefOf("/guides/queries")}>Queries</PageLink> or the{" "}
        <PageLink href="/reference">list of every endpoint</PageLink>.
      </p>
    </div>
  );
}
