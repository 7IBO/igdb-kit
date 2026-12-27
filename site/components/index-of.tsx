import { PageLink } from "./client/page-link";

/** A line leads to a page or to a part of one: its name, then what it is. */
type Line = { href: string; title: string; code?: boolean; html: string };
export type IndexGroup = { id: string; title: string; href?: string; lines: Line[] };

/** The guides by what they help to do, or the functions by topic. */
export const IndexOf = ({ groups }: { groups: IndexGroup[] }) => (
  <div className="prose">
    {groups.map((g) => (
      <section key={g.id} aria-labelledby={g.id}>
        <h2 id={g.id}>{g.href ? <PageLink href={g.href}>{g.title}</PageLink> : g.title}</h2>
        <ul className="ix">
          {g.lines.map((l) => (
            <li key={l.href}>
              <PageLink href={l.href}>{l.code ? <code>{l.title}</code> : l.title}</PageLink>
              {/* biome-ignore lint/security/noDangerouslySetInnerHtml: igdb-kit's own comments and llms.txt */}
              <span dangerouslySetInnerHTML={{ __html: l.html }} />
            </li>
          ))}
        </ul>
      </section>
    ))}
  </div>
);
