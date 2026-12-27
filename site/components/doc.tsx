import { sections } from "@/lib/md";
import { Prose } from "./client/prose";
import { FoldedToc, type Section, Toc } from "./client/toc";
import { VersionProse } from "./client/version-prose";
import { PageTop } from "./page-top";

/** A page of text: crumbs and its Markdown above it, its sections beside it. */
export function Doc({
  crumb,
  path,
  html,
  note,
  children,
  foot,
  toc = sections(html),
  tocLabel = "On this page",
}: {
  crumb: string;
  /** The page's address. */
  path: string;
  html: string;
  /** What to know before the text: that it is of an earlier version. */
  note?: React.ReactNode;
  /** What follows the text when it is not Markdown: the lists of the enums. */
  children?: React.ReactNode;
  foot?: React.ReactNode;
  toc?: Section[];
  tocLabel?: string;
}) {
  // Under 1100 px the column beside the text goes: its links fold under the
  // title and its first paragraph, when it comes before the first section.
  const h1 = html.indexOf("</h1>");
  const p = html.indexOf("</p>", h1);
  const h2 = html.indexOf("<h2", h1);
  const cut = h1 < 0 ? 0 : p > 0 && (h2 < 0 || p < h2) ? p + 4 : h1 + 5;
  const folds = toc.length > 1 && cut > 0;
  // They go to the browser: what else a list of functions holds stays out of the page's weight.
  const lines = toc.map(({ id, title, lead, covers }) => ({
    id,
    title,
    ...(lead && { lead }),
    ...(covers && { covers }),
  }));
  // The changelog tells of the latest docs: its text leads there, whatever the version being read.
  const Text = path.startsWith("/reference") ? VersionProse : Prose;
  return (
    <div className="doc">
      <div>
        <PageTop path={path}>{crumb}</PageTop>
        {note}
        {folds ? (
          <>
            <Text html={html.slice(0, cut)} />
            <FoldedToc label={tocLabel} of={lines} />
            <Text html={html.slice(cut)} />
          </>
        ) : (
          <Text html={html} />
        )}
        {children}
        {foot}
      </div>
      {toc.length > 1 && <Toc label={tocLabel} of={lines} />}
    </div>
  );
}
