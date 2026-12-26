import { Doc } from "@/components/doc";
import { IndexOf } from "@/components/index-of";
import { topicEntries } from "@/lib/functions";
import { functionGroups } from "@/lib/md";
import { FUNCTIONS } from "@/lib/seo";
import { pageMeta } from "@/lib/site";
import { allTopics } from "@/lib/topics";

export const metadata = pageMeta("/functions", FUNCTIONS.title, FUNCTIONS.description);

/** Every function on one page, by topic: what to look through when its name is not known. */
export default async function Page() {
  const topics = allTopics.map(async (t) => ({
    path: `/functions/${t.slug}`,
    title: t.title,
    entries: await topicEntries(t),
  }));
  const groups = await functionGroups(await Promise.all(topics));
  const lead =
    "What igdb-kit exports and what its queries can do, each with its options, what it returns and an example. The text is the one your editor shows.";
  return (
    <main className="main" id="main">
      <Doc crumb="igdb-kit" path="/functions" html={`<h1>Functions</h1><p>${lead}</p>`} toc={groups}>
        <IndexOf groups={groups} />
      </Doc>
    </main>
  );
}
