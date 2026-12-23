import Link from "next/link";

type Page = { title: string; href: string };

/** The page before and the page after, at the foot of a page of functions. */
export function PrevNext({ label, prev, next }: { label: string; prev?: Page; next?: Page }) {
  return (
    <nav className="pn" aria-label={label}>
      {prev ? (
        <Link href={prev.href} rel="prev">
          <small>Previous</small>
          {prev.title}
        </Link>
      ) : (
        next && <span />
      )}
      {next && (
        <Link href={next.href} rel="next" className="next">
          <small>Next</small>
          {next.title}
        </Link>
      )}
    </nav>
  );
}
