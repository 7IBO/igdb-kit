import Link from "next/link";
import { Sidebar } from "@/components/sidebar";
import { BASE, IX } from "@/lib/base";
import { guideOrder, guides } from "@/lib/md";

export const metadata = { title: "Guides", description: "The igdb-kit guides, in reading order." };

/** The guides in reading order, each with its sections. */
export default async function Page() {
  const g = (await guides()).sort((a, b) => guideOrder.indexOf(a.slug) - guideOrder.indexOf(b.slug));
  return (
    <div className="lay">
      <Sidebar kind="guides" active="" guides={g} />
      <main className="main" id="main">
        <div className="prose">
          <h1>Guides</h1>
          <ol>
            {g.map((x) => (
              <li key={x.slug}>
                <Link href={`${BASE}/guides/${x.slug}${IX}`}>{x.title}</Link>
                {x.heads.length > 0 && (
                  <span className="ref-lead"> {x.heads.map((h) => h.title).join(", ")}</span>
                )}
              </li>
            ))}
          </ol>
        </div>
      </main>
    </div>
  );
}
