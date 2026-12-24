import { grouped, guides } from "@/lib/guides";
import { allEndpoints, mostUsed, sideGroups, title } from "@/lib/schema";
import { TOPICS } from "@/lib/topics";
import { PageLink } from "./client/page-link";
import { SideMenu, type SidePart } from "./client/side-menu";

export type Kind = "guides" | "functions" | "reference";

const START = { href: "/", label: "Getting started" };
const endpoint = (e: string) => ({ href: `/reference/${e}`, label: title(e), also: e });

/** The guides' menu on a page of text, the topics' on the functions, the endpoints' on the reference. */
async function partsOf(kind: Kind): Promise<SidePart[]> {
  if (kind === "guides")
    return [
      ...grouped(await guides()).map((g) => ({
        label: g.label,
        // "Getting started" is the first of them; the list of all follows it, as in the two other menus.
        links: g.guides.flatMap((x) => {
          const link = { href: x.path, label: x.title };
          return x.path === "/" ? [link, { href: "/guides", label: "All guides" }] : [link];
        }),
      })),
      { label: "Project", links: [{ href: "/changelog", label: "Changelog" }] },
    ];
  if (kind === "functions")
    return [
      { label: "Start", links: [START, { href: "/functions", label: "All functions" }] },
      ...TOPICS.map((g) => ({
        label: g.label,
        // The filter finds a page by the functions it holds.
        links: g.topics.map((t) => ({
          href: `/functions/${t.slug}`,
          label: t.title,
          also: t.items.join(" ").replace(/\b[A-Z]\w+\./g, ""),
        })),
      })),
    ];
  return [
    {
      label: "Start",
      links: [
        START,
        { href: "/reference", label: "All endpoints" },
        { href: "/reference/enums", label: "Enums", also: "constants values ids" },
      ],
    },
    {
      label: "Most used",
      again: true,
      links: mostUsed.filter((e) => allEndpoints.includes(e)).map(endpoint),
    },
    {
      label: "Endpoints",
      links: [],
      groups: sideGroups.map((g) => ({ label: g.label, links: g.endpoints.map(endpoint) })),
    },
  ];
}

/**
 * The menu of a section beside its page: the layout of the section draws it, so it stays from one to
 * the next. Under the page, on every one, what the law asks to be a click away.
 */
export async function Frame({ kind, children }: { kind: Kind; children: React.ReactNode }) {
  return (
    <div className="lay">
      <SideMenu kind={kind} parts={await partsOf(kind)} />
      <div className="page">
        {children}
        <footer className="foot">
          <PageLink href="/legal">Legal notice</PageLink>
          <PageLink href="/privacy">Privacy</PageLink>
        </footer>
      </div>
    </div>
  );
}
