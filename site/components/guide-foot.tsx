import { guides } from "@/lib/guides";
import { PrevNext } from "./prev-next";

/**
 * At the foot of a guide: its source, and the guides before and after it in
 * the menu, unless its own text ends on where to go next.
 */
export async function GuideFoot({ slug }: { slug: string }) {
  const all = await guides();
  const at = all.findIndex((g) => g.slug === slug);
  const led = /\bnext$/i.test(all[at]?.heads.at(-1)?.title ?? "");
  const page = (g: (typeof all)[number] | undefined) =>
    g && !led ? { title: g.title, href: g.path } : undefined;
  return (
    <PrevNext label="Guides" prev={page(all[at - 1])} next={page(all[at + 1])}>
      <a
        className="edit"
        href={`https://github.com/7IBO/igdb-kit/edit/main/packages/igdb-kit/docs/${slug}.md`}
      >
        Edit this page on GitHub
      </a>
    </PrevNext>
  );
}
