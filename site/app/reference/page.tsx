import Link from "next/link";
import { Sidebar } from "@/components/sidebar";
import { guides } from "@/lib/md";
import { allEndpoints, leads, mostUsed, sideGroups, title } from "@/lib/schema";
import { INDEX } from "@/lib/seo";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/reference", INDEX.title, INDEX.description);

/** Every table on one page, by domain: what the sidebar folds away. */
export default async function Page() {
  const row = (e: string) => (
    <li key={e}>
      <Link href={`/reference/${e}`}>{title(e)}</Link> <code className="nb">{e}</code>
      {leads[e] && <span className="ref-lead"> {leads[e]}</span>}
    </li>
  );
  return (
    <div className="lay">
      <Sidebar kind="reference" active="" guides={await guides()} />
      <main className="main" id="main">
        <div className="prose ref-ix">
          <h1>API reference</h1>
          <p>The {allEndpoints.length} tables of IGDB, each with its fields, its links and a query to run.</p>
          <p>
            Their fixed values, such as <code>Platform.PlayStation5</code>, are listed in{" "}
            <Link href="/reference/enums">Enums</Link>.
          </p>
          <p>
            Postman, or a client in another language, can read them all from{" "}
            <a href="/openapi.json">openapi.json</a>, in OpenAPI 3.1.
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
