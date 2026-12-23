import { Doc } from "@/components/doc";
import { Sidebar } from "@/components/sidebar";
import { changelog, guides } from "@/lib/md";

export const metadata = { title: "Changelog" };

export default async function Page() {
  const { html, markdown } = await changelog();
  return (
    <div className="lay">
      <Sidebar kind="guides" active="changelog" guides={await guides()} />
      <main className="main" id="main">
        <Doc crumb="Project" html={html} markdown={markdown} />
      </main>
    </div>
  );
}
