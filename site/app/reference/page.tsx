import { Breaks } from "@/components/breaks";
import { PageLink } from "@/components/client/page-link";
import { Doc } from "@/components/doc";
import { slugOf } from "@/lib/guides";
import { render } from "@/lib/md";
import { mostUsed, REFERENCE_INTRO, sideGroups } from "@/lib/schema";
import { INDEX, leadOf } from "@/lib/seo";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/reference", INDEX.title, INDEX.description);

/** Every endpoint on one page, by domain: what the sidebar folds away. */
export default async function Page() {
  const groups = [{ label: "Most used", endpoints: mostUsed }, ...sideGroups];
  return (
    <main className="main" id="main">
      <Doc
        crumb="igdb-kit"
        path="/reference"
        html={await render(REFERENCE_INTRO)}
        toc={groups.map((g) => ({ id: slugOf(g.label), title: g.label }))}
      >
        <div className="prose ref-ix">
          {groups.map((g) => (
            <section key={g.label} aria-labelledby={slugOf(g.label)}>
              <h2 id={slugOf(g.label)}>{g.label}</h2>
              <ul className="ix">
                {g.endpoints.map((e) => (
                  <li key={e}>
                    <PageLink href={`/reference/${e}`}>
                      <code>
                        <Breaks>{e}</Breaks>
                      </code>
                    </PageLink>
                    <span>{leadOf(e)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </Doc>
    </main>
  );
}
