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
  return (
    <div className="doc">
      <div>
        <div className="head">
          <span className="crumbs flat">{crumb}</span>
          <CopyPage text={markdown} />
        </div>
        <Prose html={html} />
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
