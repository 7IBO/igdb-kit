import { Doc } from "@/components/doc";
import { Sidebar } from "@/components/sidebar";
import { About } from "@/components/trail";
import { guides, start } from "@/lib/md";
import { KIT } from "@/lib/schema";
import { HOME } from "@/lib/seo";
import { pageMeta, product } from "@/lib/site";

export const metadata = pageMeta("/", HOME.title, HOME.description);

export default async function Page() {
  const { html, markdown } = await start();
  return (
    <div className="lay">
      <Sidebar kind="guides" active="start" guides={await guides()} />
      <main className="main" id="main">
        <About data={product(KIT.version, HOME.description)} />
        <Doc crumb="Start" html={html} markdown={markdown} />
      </main>
    </div>
  );
}
