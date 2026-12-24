import { Doc } from "@/components/doc";
import { GuideFoot } from "@/components/guide-foot";
import { About } from "@/components/trail";
import { guide } from "@/lib/md";
import { KIT } from "@/lib/schema";
import { HOME } from "@/lib/seo";
import { pageMeta, product } from "@/lib/site";

export const metadata = pageMeta("/", HOME.title, HOME.description);

/** The guide Getting started: what a visitor who types the address reads first. */
export default async function Page() {
  return (
    <main className="main" id="main">
      <About data={product(KIT.version, HOME.description)} />
      <Doc
        crumb="Start"
        path="/"
        html={await guide("getting-started")}
        foot={<GuideFoot slug="getting-started" />}
      />
    </main>
  );
}
