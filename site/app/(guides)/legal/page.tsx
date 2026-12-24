import { Doc } from "@/components/doc";
import { legalText } from "@/lib/legal";
import { render } from "@/lib/md";
import { LEGAL } from "@/lib/seo";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/legal", LEGAL.title, LEGAL.description);

export default async function Page() {
  return (
    <main className="main" id="main">
      <Doc crumb="Project" path="/legal" html={await render(await legalText("legal"))} />
    </main>
  );
}
