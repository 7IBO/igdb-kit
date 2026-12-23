import Link from "next/link";

type Page = { title: string; href: string };

/** The page before and the page after, at the foot of a guide or of a page of functions. */
export function PrevNext({
  label,
  prev,
  next,
  children,
}: {
  label: string;
  prev?: Page;
  next?: Page;
  children?: React.ReactNode;
}) {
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
      {children}
    </nav>
  );
}
