import Link from "next/link";
import { Doc } from "@/components/doc";
import { Sidebar } from "@/components/sidebar";
import { BASE, IX } from "@/lib/base";
import { guide, guideOrder, guides } from "@/lib/md";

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
  // The reading order of the sidebar, for "previous" and "next".
  const all = (await guides()).sort((a, b) => guideOrder.indexOf(a.slug) - guideOrder.indexOf(b.slug));
  const at = all.findIndex((g) => g.slug === slug);
  const [prev, next] = [all[at - 1], all[at + 1]];
  const foot = (
    <nav className="pn" aria-label="Guides">
      {prev ? (
        <Link href={`${BASE}/guides/${prev.slug}${IX}`} rel="prev">
          <small>Previous</small>
          {prev.title}
        </Link>
      ) : (
        <span />
      )}
      {next && (
        <Link href={`${BASE}/guides/${next.slug}${IX}`} rel="next" className="next">
          <small>Next</small>
          {next.title}
        </Link>
      )}
      <a
        className="edit"
        href={`https://github.com/7IBO/igdb-kit/edit/main/packages/igdb-kit/docs/${slug}.md`}
      >
        Edit this page on GitHub
      </a>
    </nav>
  );
  return (
    <div className="lay">
      <Sidebar kind="guides" active={`guide:${slug}`} guides={await guides()} />
      <main className="main" id="main">
        <Doc crumb="Guides" html={html} markdown={markdown} foot={foot} />
      </main>
    </div>
  );
}
