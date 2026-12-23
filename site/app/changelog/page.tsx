import { Doc } from "@/components/doc";
import { Sidebar } from "@/components/sidebar";
import { changelog } from "@/lib/changelog";
import { guides } from "@/lib/guides";
import { CHANGELOG } from "@/lib/seo";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/changelog", CHANGELOG.title, CHANGELOG.description);

export default async function Page() {
  const { html, toc } = await changelog();
  return (
    <div className="lay">
      <Sidebar kind="guides" active="changelog" guides={await guides()} />
      <main className="main" id="main">
        <Doc crumb="Project" path="/changelog" html={html} toc={toc} tocLabel="Versions" />
      </main>
    </div>
  );
}
