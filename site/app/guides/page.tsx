import Link from "next/link";
import { PageTop } from "@/components/page-top";
import { Sidebar } from "@/components/sidebar";
import { guideOrder, guides } from "@/lib/md";
import { GUIDES } from "@/lib/seo";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/guides", GUIDES.title, GUIDES.description);

/** The guides in reading order, each with its sections. */
export default async function Page() {
  const g = (await guides()).sort((a, b) => guideOrder.indexOf(a.slug) - guideOrder.indexOf(b.slug));
  return (
    <div className="lay">
      <Sidebar kind="guides" active="" guides={g} />
      <main className="main" id="main">
        <div className="prose">
          <PageTop path="/guides">Guides</PageTop>
          <h1>Guides</h1>
          <ol>
            {g.map((x) => (
              <li key={x.slug}>
                <Link href={`/guides/${x.slug}`}>{x.title}</Link>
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
