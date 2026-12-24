import { Doc } from "@/components/doc";
import { legalText } from "@/lib/legal";
import { render } from "@/lib/md";
import { PRIVACY } from "@/lib/seo";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/privacy", PRIVACY.title, PRIVACY.description);

export default async function Page() {
  return (
    <main className="main" id="main">
      <Doc crumb="Project" path="/privacy" html={await render(await legalText("privacy"))} />
    </main>
  );
}
