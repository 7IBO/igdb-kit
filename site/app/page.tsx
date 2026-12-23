import { Doc } from "@/components/doc";
import { Sidebar } from "@/components/sidebar";
import { guides, start } from "@/lib/md";
import { HOME } from "@/lib/seo";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/", HOME.title, HOME.description);

export default async function Page() {
  const { html, markdown } = await start();
  return (
    <div className="lay">
      <Sidebar kind="guides" active="start" guides={await guides()} />
      <main className="main" id="main">
        <Doc crumb="Start" html={html} markdown={markdown} />
      </main>
    </div>
  );
}
