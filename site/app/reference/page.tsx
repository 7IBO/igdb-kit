import Link from "next/link";
import { Breaks } from "@/components/breaks";
import { PageTop } from "@/components/page-top";
import { Sidebar } from "@/components/sidebar";
import { guides } from "@/lib/md";
import { allEndpoints, leads, mostUsed, sideGroups, title } from "@/lib/schema";
import { INDEX } from "@/lib/seo";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/reference", INDEX.title, INDEX.description);

/** A file opens beside the docs, as the guides' links to it do. */
const File = ({ of }: { of: string }) => (
  <a className="ext" href={`/${of}`} target="_blank" rel="noreferrer">
    {of}
    <span className="sr"> (opens in a new tab)</span>
  </a>
);

/** Every table on one page, by domain: what the sidebar folds away. */
export default async function Page() {
  const row = (e: string) => (
    <li key={e}>
      <Link href={`/reference/${e}`}>{title(e)}</Link>{" "}
      <code>
        <Breaks>{e}</Breaks>
      </code>
      {leads[e] && <span className="ref-lead"> {leads[e]}</span>}
    </li>
  );
  return (
    <div className="lay">
      <Sidebar kind="reference" active="" guides={await guides()} />
      <main className="main" id="main">
        <div className="prose ref-ix">
          <PageTop path="/reference">Reference</PageTop>
          <h1>API reference</h1>
          <p>The {allEndpoints.length} tables of IGDB, each with its fields, its links and a query to run.</p>
          <p>
            Their fixed values, such as <code>Platform.PlayStation5</code>, are listed in{" "}
            <Link href="/reference/enums">Enums</Link>.
          </p>
          <p>
            All of them in one file: <File of="igdb.md" /> for an assistant, <File of="openapi.json" />{" "}
            (OpenAPI 3.1) for Postman or a client generator.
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
