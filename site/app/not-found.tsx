import { Lost } from "@/components/client/lost";
import { Sidebar } from "@/components/sidebar";
import { TOPICS } from "@/lib/functions";
import { guides } from "@/lib/md";
import { allEndpoints, title } from "@/lib/schema";

export const metadata = { title: "No page here" };

export default async function NotFound() {
  const g = await guides();
  const pages = [
    ...g.map((x) => ({ title: x.title, path: `/guides/${x.slug}` })),
    ...TOPICS.flatMap((x) => x.topics).map((x) => ({
      title: `${x.title}, functions`,
      path: `/functions/${x.slug}`,
    })),
    ...allEndpoints.map((e) => ({ title: `${title(e)} (${e})`, path: `/reference/${e}` })),
  ];
  return (
    <div className="lay">
      <Sidebar kind="guides" active="" guides={g} />
      <main className="main" id="main">
        <Lost pages={pages} />
      </main>
    </div>
  );
}
