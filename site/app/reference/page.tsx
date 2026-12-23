import Link from "next/link";
import { Sidebar } from "@/components/sidebar";
import { BASE, IX } from "@/lib/base";
import { guides } from "@/lib/md";
import { allEndpoints, leads, mostUsed, sideGroups, title } from "@/lib/schema";

export const metadata = {
  title: "API reference",
  description: "Every IGDB table igdb-kit reads, by domain, each with its fields and a query you can run.",
};

/** Every table on one page, by domain: what the sidebar folds away. */
export default async function Page() {
  const row = (e: string) => (
    <li key={e}>
      <Link href={`${BASE}/reference/${e}${IX}`}>{title(e)}</Link> <code className="nb">{e}</code>
      {leads[e] && <span className="ref-lead"> {leads[e]}</span>}
    </li>
  );
  return (
    <div className="lay">
      <Sidebar kind="reference" active="" guides={await guides()} />
      <main className="main" id="main">
        <div className="prose ref-ix">
          <h1>API reference</h1>
          <p>
            The {allEndpoints.length} tables of IGDB that igdb-kit reads, each with its fields, its links to
            the other tables and a query to run.
          </p>
          <h2>Most used</h2>
          <ul>{mostUsed.filter((e) => allEndpoints.includes(e)).map(row)}</ul>
          {sideGroups.map((g) => (
            <section key={g.label}>
              <h2>{g.label}</h2>
              <ul>{g.endpoints.map(row)}</ul>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
