/** At the foot of a guide, under its own « Next »: its source. */
export function GuideFoot({ slug }: { slug: string }) {
  return (
    <p className="edit">
      <a href={`https://github.com/7IBO/igdb-kit/edit/main/packages/igdb-kit/docs/${slug}.md`}>
        Edit this page on GitHub
      </a>
    </p>
  );
}
