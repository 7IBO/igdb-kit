import { Doc } from "@/components/doc";
import { GuideFoot } from "@/components/guide-foot";
import { Sidebar } from "@/components/sidebar";
import { About } from "@/components/trail";
import { guides } from "@/lib/guides";
import { guide } from "@/lib/md";
import { KIT } from "@/lib/schema";
import { HOME } from "@/lib/seo";
import { pageMeta, product } from "@/lib/site";

export const metadata = pageMeta("/", HOME.title, HOME.description);

/** The guide Getting started: what a visitor who types the address reads first. */
export default async function Page() {
  return (
    <div className="lay">
      <Sidebar kind="guides" active="guide:getting-started" guides={await guides()} />
      <main className="main" id="main">
        <About data={product(KIT.version, HOME.description)} />
        <Doc
          crumb="Start"
          path="/"
          html={await guide("getting-started")}
          foot={<GuideFoot slug="getting-started" />}
        />
      </main>
    </div>
  );
}
