import { Doc } from "@/components/doc";
import { GuideFoot } from "@/components/guide-foot";
import { Sidebar } from "@/components/sidebar";
import { Trail } from "@/components/trail";
import { guidePath, guides } from "@/lib/guides";
import { guide } from "@/lib/md";
import { GUIDE } from "@/lib/seo";
import { pageMeta } from "@/lib/site";

export const dynamicParams = false;
export async function generateStaticParams() {
  // Getting started is the home page.
  return (await guides()).filter((g) => g.path !== "/").map((g) => ({ slug: g.slug }));
}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { title, description } = GUIDE[slug] as (typeof GUIDE)[string];
  return pageMeta(guidePath(slug), title, description);
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const all = await guides();
  const path = guidePath(slug);
  return (
    <div className="lay">
      <Trail
        of={[
          ["Guides", "/guides"],
          [all.find((g) => g.slug === slug)?.title ?? slug, path],
        ]}
      />
      <Sidebar kind="guides" active={`guide:${slug}`} guides={all} />
      <main className="main" id="main">
        <Doc crumb="Guides" path={path} html={await guide(slug)} foot={<GuideFoot slug={slug} />} />
      </main>
    </div>
  );
}
