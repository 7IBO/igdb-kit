import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { functionGroups, guideGroups, olderText } from "@/lib/md";
import { olderOf, versions } from "@/lib/older";
import { mdPath, NAME } from "@/lib/site";
import { inVersion, type Version } from "@/lib/versions";
import { PageLink } from "./client/page-link";
import { Doc } from "./doc";
import { IndexOf } from "./index-of";
import { PrevNext } from "./prev-next";

/** The parts of an address under its version: functions, query. */
type At = { version: string; page: string[] };

async function read({ version, page: parts }: At) {
  const older = await olderOf(version);
  const page = older?.pages.get([older.base, ...parts].join("/"));
  return older && page ? { older, page } : notFound();
}

/** Its own title, and the version in it. The latest docs are the ones to find: these are for who stays on this one. */
export async function olderMeta(at: At): Promise<Metadata> {
  const { older, page } = await read(at);
  return {
    title: { absolute: `${page.title} · ${NAME} ${older.minor}` },
    description: `${page.title}, in the docs of ${NAME} ${older.minor}, an earlier version.`,
    alternates: { types: { "text/markdown": mdPath(page.path) } },
    robots: { index: false, follow: true },
  };
}

/** A page of an earlier version, drawn as today's, under the way to the latest. */
export async function OlderPage(at: At) {
  const { older, page } = await read(at);
  const [section] = at.page;
  const topics = older.functions.flatMap((g) => g.topics);
  const groups =
    at.page.length > 1 || !section
      ? undefined
      : section === "guides"
        ? await guideGroups(older.guides, older.names)
        : await functionGroups(topics, older.names);
  const all = await versions();
  const [latest] = all as [Version];
  const same = inVersion(latest, page.path, all);
  const n = topics.findIndex((t) => t.path === page.path);
  const link = (t: (typeof topics)[number] | undefined) => t && { title: t.title, href: t.path };
  return (
    <main className="main" id="main">
      <Doc
        crumb={groups ? NAME : section === "functions" ? "Functions" : section ? "Guides" : "Start"}
        path={page.path}
        html={groups ? `<h1>${page.title}</h1><p>${page.lead}</p>` : await olderText(older, page)}
        toc={groups}
        note={
          <p className="older">
            These docs are for {NAME} {older.minor}. Read{" "}
            <PageLink href={same}>
              {same === "/" && section ? "the latest docs" : "this page for the latest version"}
            </PageLink>
            , or <PageLink href="/changelog">what changed</PageLink>.
          </p>
        }
        foot={
          n < 0 ? undefined : (
            <PrevNext label="Functions" prev={link(topics[n - 1])} next={link(topics[n + 1])} />
          )
        }
      >
        {groups && <IndexOf groups={groups} />}
      </Doc>
    </main>
  );
}
