import { Doc } from "@/components/doc";
import { PrevNext } from "@/components/prev-next";
import { Sidebar } from "@/components/sidebar";
import { Trail } from "@/components/trail";
import { TOPICS, topicOf } from "@/lib/functions";
import { guides } from "@/lib/guides";
import { functionTopic } from "@/lib/md";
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
  const html = await functionTopic(topic);
  const at = all.findIndex((t) => t.slug === topic);
  const page = (t: (typeof all)[number] | undefined) => t && { title: t.title, href: `/functions/${t.slug}` };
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
          path={`/functions/${topic}`}
          html={html}
          foot={<PrevNext label="Functions" prev={page(all[at - 1])} next={page(all[at + 1])} />}
        />
      </main>
    </div>
  );
}
