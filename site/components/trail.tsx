import { trail } from "@/lib/site";

/** The crumbs of a page for search engines, which show them in place of its address. */
export function Trail({ of }: { of: [name: string, path: string][] }) {
  return (
    <script
      type="application/ld+json"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: our own names and addresses, with < escaped
      dangerouslySetInnerHTML={{ __html: JSON.stringify(trail(of)).replace(/</g, "\\u003c") }}
    />
  );
}
