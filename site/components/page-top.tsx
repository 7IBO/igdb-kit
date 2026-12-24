import { AsMarkdown } from "./client/copy-page";

/** Over a page's title: where the page sits, and its Markdown. */
export const PageTop = ({ path, children }: { path: string; children: React.ReactNode }) => (
  <div className="page-top">
    <span className="crumbs flat">{children}</span>
    <AsMarkdown path={path} />
  </div>
);
