import { CopyPage } from "./client/copy-page";
import { sections } from "@/lib/md";

/** A page of text: crumbs and Copy page above it, its sections beside it. */
export function Doc({ crumb, html, markdown }: { crumb: string; html: string; markdown: string }) {
  const toc = sections(html);
  return (
    <div className="doc">
      <div>
        <div className="head">
          <span className="crumbs" style={{ margin: 0 }}>{crumb}</span>
          <CopyPage text={markdown} />
        </div>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: built from the package's own Markdown */}
        <article className="prose" dangerouslySetInnerHTML={{ __html: html }} />
      </div>
      {toc.length > 1 && (
        <nav className="toc" aria-label="On this page">
          <div className="h">On this page</div>
          {toc.map((t) => <a key={t.id} href={`#${t.id}`}>{t.title}</a>)}
        </nav>
      )}
    </div>
  );
}
