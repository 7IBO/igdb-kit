import { grouped, guides } from "@/lib/guides";
import type { Older } from "@/lib/older";
import { allEndpoints, mostUsed, sideGroups, title } from "@/lib/schema";
import { TOPICS } from "@/lib/topics";
import { PageLink } from "./client/page-link";
import { SideMenu, type SidePart } from "./client/side-menu";

export type Kind = "guides" | "functions" | "reference";

const start = (base = "") => ({ href: base || "/", label: "Getting started" });
const endpoint = (e: string) => ({ href: `/reference/${e}`, label: title(e), also: e });

/** The pages of functions, by topic. The filter finds one by the functions it holds. */
const topics = () =>
  TOPICS.map((g) => ({
    label: g.label,
    links: g.topics.map((t) => ({
      href: `/functions/${t.slug}`,
      label: t.title,
      also: t.items.join(" ").replace(/\b[A-Z]\w+\./g, ""),
    })),
  }));
const olderTopics = (v: Older) =>
  v.functions.map((g) => ({
    label: g.label,
    links: g.topics.map((t) => ({
      href: t.path,
      label: t.title,
      also: [...t.entries.map((e) => e.title), ...t.helpers].join(" "),
    })),
  }));

/** The guides' menu on a page of text, the topics' on the functions, the endpoints' on the reference. */
async function partsOf(kind: Kind, older?: Older): Promise<SidePart[]> {
  const base = older?.base ?? "";
  if (kind === "guides")
    return [
      ...(older?.guides ?? grouped(await guides())).map((g) => ({
        label: g.label,
        // "Getting started" is the first of them; the list of all follows it, as in the two other menus.
        links: g.guides.flatMap((x) => {
          const link = { href: x.path, label: x.title };
          return x.path === start(base).href
            ? [link, { href: `${base}/guides`, label: "All guides" }]
            : [link];
        }),
      })),
      { label: "Project", links: [{ href: "/changelog", label: "Changelog" }] },
    ];
  if (kind === "functions")
    return [
      { label: "Start", links: [start(base), { href: `${base}/functions`, label: "All functions" }] },
      ...(older ? olderTopics(older) : topics()),
    ];
  return [
    {
      label: "Start",
      links: [
        start(),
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
export async function Frame({
  kind,
  older,
  children,
}: {
  kind: Kind;
  /** The earlier version whose pages these are. */
  older?: Older;
  children: React.ReactNode;
}) {
  const base = older?.base ?? "";
  return (
    <div className="lay">
      <SideMenu kind={kind + base} base={base} parts={await partsOf(kind, older)} />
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
