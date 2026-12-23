import Link from "next/link";
import { Doc } from "@/components/doc";
import { Sidebar } from "@/components/sidebar";
import { Trail } from "@/components/trail";
import { TOPICS, topicOf } from "@/lib/functions";
import { functionTopic, guides } from "@/lib/md";
import { TOPIC } from "@/lib/seo";
import { pageMeta } from "@/lib/site";

const all = TOPICS.flatMap((g) => g.topics);

export const dynamicParams = false;
export const generateStaticParams = () => all.map((t) => ({ topic: t.slug }));
export async function generateMetadata({ params }: { params: Promise<{ topic: string }> }) {
  const { topic } = await params;
  const { title, description } = TOPIC[topic] as (typeof TOPIC)[string];
  return pageMeta(`/functions/${topic}`, title, description);
}

export default async function Page({ params }: { params: Promise<{ topic: string }> }) {
  const { topic } = await params;
  const { html, markdown } = await functionTopic(topic);
  const at = all.findIndex((t) => t.slug === topic);
  const [prev, next] = [all[at - 1], all[at + 1]];
  return (
    <div className="lay">
      <Trail
        of={[
          ["Functions", "/functions"],
          [topicOf(topic)?.title ?? topic, `/functions/${topic}`],
        ]}
      />
      <Sidebar kind="functions" active={`fn:${topic}`} guides={await guides()} />
      <main className="main" id="main">
        <Doc
          crumb="Functions"
          html={html}
          markdown={markdown}
          foot={
            <nav className="pn" aria-label="Functions">
              {prev ? (
                <Link href={`/functions/${prev.slug}`} rel="prev">
                  <small>Previous</small>
                  {prev.title}
                </Link>
              ) : (
                <span />
              )}
              {next && (
                <Link href={`/functions/${next.slug}`} rel="next" className="next">
                  <small>Next</small>
                  {next.title}
                </Link>
              )}
            </nav>
          }
        />
      </main>
    </div>
  );
}
