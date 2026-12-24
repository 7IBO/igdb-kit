import { PageLink } from "./client/page-link";

type Page = { title: string; href: string };

/** The page before and the page after, at the foot of a page of functions. */
export function PrevNext({ label, prev, next }: { label: string; prev?: Page; next?: Page }) {
  return (
    <nav className="pn" aria-label={label}>
      {prev ? (
        <PageLink href={prev.href} rel="prev">
          <small>Previous</small>
          {prev.title}
        </PageLink>
      ) : (
        next && <span />
      )}
      {next && (
        <PageLink href={next.href} rel="next" className="next">
          <small>Next</small>
          {next.title}
        </PageLink>
      )}
    </nav>
  );
}
