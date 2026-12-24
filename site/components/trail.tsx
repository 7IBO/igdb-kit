import { trail } from "@/lib/site";

/** Data about a page, as search engines read it. */
export function About({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: our own names and addresses, with < escaped
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

/** The crumbs of a page for search engines, which show them in place of its address. */
export const Trail = ({ of }: { of: [name: string, path: string][] }) => <About data={trail(of)} />;
