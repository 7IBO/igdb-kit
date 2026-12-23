import Link from "next/link";
import { Doc } from "@/components/doc";
import { Sidebar } from "@/components/sidebar";
import { TOPICS, topicEntries } from "@/lib/functions";
import { guides, inline } from "@/lib/md";
import { FUNCTIONS } from "@/lib/seo";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/functions", FUNCTIONS.title, FUNCTIONS.description);

/** Every function on one page, by topic: what to look through when its name is not known. */
export default async function Page() {
  const topics = await Promise.all(
    TOPICS.flatMap((g) => g.topics).map(async (t) => ({
      ...t,
      list: await Promise.all(
        (await topicEntries(t)).map(async (e) => ({ ...e, html: await inline(e.text) })),
      ),
    })),
  );
  const lead =
    "What igdb-kit exports and what its queries can do, each with its options, what it returns and an example. The text is the one your editor shows.";
  const markdown = `# Functions\n\n${lead}\n\n${topics
    .map((t) => `## ${t.title}\n\n${t.list.map((e) => `- \`${e.title}\`: ${e.text}`).join("\n")}`)
    .join("\n\n")}\n`;
  return (
    <div className="lay">
      <Sidebar kind="functions" active="functions" guides={await guides()} />
      <main className="main" id="main">
        <Doc
          crumb="igdb-kit"
          html={`<h1>Functions</h1><p>${lead}</p>`}
          markdown={markdown}
          toc={topics.map((t) => ({ id: t.slug, title: t.title, note: String(t.list.length) }))}
        >
          <div className="prose">
            {topics.map((t) => (
              <section key={t.slug} aria-labelledby={t.slug}>
                <h2 id={t.slug}>
                  <Link href={`/functions/${t.slug}`}>{t.title}</Link>
                </h2>
                <ul className="fn-ix">
                  {t.list.map((e) => (
                    <li key={e.id}>
                      <Link href={`/functions/${t.slug}#${e.id}`}>
                        {e.code ? <code>{e.title}</code> : e.title}
                      </Link>
                      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: igdb-kit's own comments */}
                      <span dangerouslySetInnerHTML={{ __html: e.html }} />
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
