import { Doc } from "@/components/doc";
import { IndexOf } from "@/components/index-of";
import { grouped, guides } from "@/lib/guides";
import { guideGroups } from "@/lib/md";
import { GUIDES } from "@/lib/seo";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/guides", GUIDES.title, GUIDES.description);

/** The guides by what they help to do, each with what it holds. */
export default async function Page() {
  const groups = await guideGroups(grouped(await guides()));
  return (
    <main className="main" id="main">
      <Doc
        crumb="igdb-kit"
        path="/guides"
        html="<h1>Guides</h1><p>What to read for what you want to do. The options of a function are on its page, in <a href='/functions'>Functions</a>.</p>"
        toc={groups}
      >
        <IndexOf groups={groups} />
      </Doc>
    </main>
  );
}
