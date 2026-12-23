import Link from "next/link";
import { Doc } from "@/components/doc";
import { Sidebar } from "@/components/sidebar";
import { grouped, guides, slugOf } from "@/lib/guides";
import { inline } from "@/lib/md";
import { GUIDES } from "@/lib/seo";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/guides", GUIDES.title, GUIDES.description);

/** The guides by what they help to do, each with what it holds. */
export default async function Page() {
  const all = await guides();
  // After a colon in llms.txt, a sentence of its own here.
  const said = async (lead: string) => (await inline(lead)).replace(/^[a-z]/, (c) => c.toUpperCase());
  const groups = grouped(await Promise.all(all.map(async (g) => ({ ...g, html: await said(g.lead) }))));
  return (
    <div className="lay">
      <Sidebar kind="guides" active="" guides={all} />
      <main className="main" id="main">
        <Doc
          crumb="igdb-kit"
          path="/guides"
          html="<h1>Guides</h1><p>What to read for what you want to do. The options of a function are on its page, in <a href='/functions'>Functions</a>.</p>"
          toc={groups.map((g) => ({ id: slugOf(g.label), title: g.label }))}
        >
          <div className="prose">
            {groups.map((g) => (
              <section key={g.label} aria-labelledby={slugOf(g.label)}>
                <h2 id={slugOf(g.label)}>{g.label}</h2>
                <ul className="fn-ix">
                  {g.guides.map((x) => (
                    <li key={x.slug}>
                      <Link href={x.path}>{x.title}</Link>
                      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: the package's own llms.txt */}
                      <span dangerouslySetInnerHTML={{ __html: x.html }} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Doc>
      </main>
    </div>
  );
}
