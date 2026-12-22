import { Doc } from "@/components/doc";
import { Sidebar } from "@/components/sidebar";
import { BASE } from "@/lib/base";
import { guide, guides } from "@/lib/md";

export const dynamicParams = false;
export async function generateStaticParams() {
  return (await guides()).map((g) => ({ slug: g.slug }));
}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return { title: (await guides()).find((g) => g.slug === slug)?.title };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { html, markdown } = await guide(slug, BASE);
  return (
    <div className="lay">
      <Sidebar kind="guides" active={`guide:${slug}`} guides={await guides()} />
      <main className="main">
        <Doc crumb="Guides" html={html} markdown={markdown} />
      </main>
    </div>
  );
}
