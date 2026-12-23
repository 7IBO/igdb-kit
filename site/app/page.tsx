import { Doc } from "@/components/doc";
import { Sidebar } from "@/components/sidebar";
import { BASE } from "@/lib/base";
import { guides, start } from "@/lib/md";

export default async function Page() {
  const { html, markdown } = await start(BASE);
  return (
    <div className="lay">
      <Sidebar kind="guides" active="start" guides={await guides()} />
      <main className="main" id="main">
        <Doc crumb="Start" html={html} markdown={markdown} />
      </main>
    </div>
  );
}
