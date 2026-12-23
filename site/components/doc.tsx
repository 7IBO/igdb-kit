import { sections } from "@/lib/md";
import { CopyPage } from "./client/copy-page";
import { Prose } from "./client/prose";
import { FoldedToc, type Section, Toc } from "./client/toc";

/** A page of text: crumbs and Copy page above it, its sections beside it. */
export function Doc({
  crumb,
  html,
  markdown,
  children,
  foot,
  toc = sections(html),
  tocLabel = "On this page",
}: {
  crumb: string;
  html: string;
  markdown: string;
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
  return (
    <div className="doc">
      <div>
        <div className="head">
          <span className="crumbs flat">{crumb}</span>
          <CopyPage text={markdown} />
        </div>
        {folds ? (
          <>
            <Prose html={html.slice(0, cut)} />
            <FoldedToc label={tocLabel} of={toc} />
            <Prose html={html.slice(cut)} />
          </>
        ) : (
          <Prose html={html} />
        )}
        {children}
        {foot}
      </div>
      {toc.length > 1 && <Toc label={tocLabel} of={toc} />}
    </div>
  );
}
