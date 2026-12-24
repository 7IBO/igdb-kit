import { Doc } from "@/components/doc";
import { changelog } from "@/lib/changelog";
import { CHANGELOG } from "@/lib/seo";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/changelog", CHANGELOG.title, CHANGELOG.description);

export default async function Page() {
  const { html, toc } = await changelog();
  return (
    <main className="main" id="main">
      <Doc crumb="Project" path="/changelog" html={html} toc={toc} tocLabel="Versions" />
    </main>
  );
}
