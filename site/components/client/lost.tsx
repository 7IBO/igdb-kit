"use client";
// What a wrong address gets: the closest pages to what was typed (a table
// misspelt, a guide renamed), then the search.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

function distance(a: string, b: string) {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return d[b.length];
}

export function Lost({ pages }: { pages: { title: string; path: string }[] }) {
  // The page is written once, at build, for every wrong address: the address
  // itself is known in the browser only, and read any sooner React threw the
  // whole page away to draw it again.
  const typed = usePathname() ?? "";
  const [path, setPath] = useState("");
  useEffect(() => setPath(typed), [typed]);
  const last = path.split("/").filter(Boolean).pop()?.toLowerCase() ?? "";
  const near = last
    ? pages
        .map((p) => ({ p, d: distance(last, p.path.split("/").pop() ?? "") }))
        .filter((x) => x.d <= Math.max(2, Math.floor(last.length / 3)))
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
                <Link href={`${p.path}`}>{p.title}</Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <p>
        Search with <kbd>Ctrl K</kbd>, or start from <Link href="/guides/queries">Queries</Link> or the{" "}
        <Link href="/reference">list of every table</Link>.
      </p>
    </div>
  );
}
