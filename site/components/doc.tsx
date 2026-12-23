import { sections } from "@/lib/md";
import { CopyPage } from "./client/copy-page";
import { Prose } from "./client/prose";

/** A page of text: crumbs and Copy page above it, its sections beside it. */
export function Doc({
  crumb,
  html,
  markdown,
  foot,
}: {
  crumb: string;
  html: string;
  markdown: string;
  foot?: React.ReactNode;
}) {
  const toc = sections(html);
  const h1 = html.indexOf("</h1>");
  const p = h1 < 0 ? -1 : html.indexOf("</p>", h1);
  const cut = p < 0 ? 0 : p + 4;
  return (
    <div className="doc">
      <div>
        <div className="head">
          <span className="crumbs flat">{crumb}</span>
          <CopyPage text={markdown} />
        </div>
        {/* Under 1100 px the column beside the text goes: its links fold
            under the title and its first paragraph. */}
        {toc.length > 1 && cut > 0 ? (
          <>
            <Prose html={html.slice(0, cut)} />
            <details className="toc-m">
              <summary>On this page</summary>
              {toc.map((t) => (
                <a key={t.id} href={`#${t.id}`}>
                  {t.title}
                </a>
              ))}
            </details>
            <Prose html={html.slice(cut)} />
          </>
        ) : (
          <Prose html={html} />
        )}
        {foot}
      </div>
      {toc.length > 1 && (
        <nav className="toc" aria-label="On this page">
          <div className="h">On this page</div>
          {toc.map((t) => (
            <a key={t.id} href={`#${t.id}`}>
              {t.title}
            </a>
          ))}
        </nav>
      )}
    </div>
  );
}
