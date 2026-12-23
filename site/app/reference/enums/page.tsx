import Link from "next/link";
import { Breaks } from "@/components/breaks";
import { Doc } from "@/components/doc";
import { Sidebar } from "@/components/sidebar";
import { Trail } from "@/components/trail";
import { type Enum, enums } from "@/lib/enums";
import { guides, render } from "@/lib/md";
import { ENUMS } from "@/lib/seo";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/reference/enums", ENUMS.title, ENUMS.description);

/** Past this many, an enum shows its first values and leads to its table for the rest. */
const WHOLE = 40;
const FIRST = 24;

const intro = (count: number, values: number) => `# Enums

IGDB keeps its fixed values in tables, by id. igdb-kit exports ${count} of them as typed constants, ${values.toLocaleString("en-US")} values in all: write the name, the id goes out, with no request to look it up.

\`\`\`ts
import { GameType, Platform } from "igdb-kit";

await igdb.games
  .select("name")
  .where((g) => g.platforms.any(Platform.PlayStation5))
  .where((g) => g.game_type.eq(GameType.MainGame));
\`\`\`
`;

const fieldHref = (path: string) => `/reference/${path.split(".")[0]}#field-${path.split(".")[1]}`;

function Card({ of }: { of: Enum }) {
  const shown = of.values.length > WHOLE ? of.values.slice(0, FIRST) : of.values;
  const fields = of.used.slice(0, 3);
  return (
    <section className="mt-8" aria-labelledby={of.name}>
      <h3 id={of.name} className="mono">
        <Breaks>{of.name}</Breaks>
      </h3>
      <p className="mt-1 text-secondary-foreground">
        {of.about} In{" "}
        {fields.map((f, i) => (
          <span key={f}>
            {i > 0 && ", "}
            <Link href={fieldHref(f)}>
              <code>
                <Breaks>{f}</Breaks>
              </code>
            </Link>
          </span>
        ))}
        {of.used.length > 3 && ` and ${of.used.length - 3} more`}.
      </p>
      <ul className="enum-v">
        {shown.map((v) => (
          <li key={v.id} title={v.label}>
            <code>
              <Breaks>{v.key}</Breaks>
            </code>
            <span>{v.id}</span>
          </li>
        ))}
      </ul>
      {shown.length < of.values.length && (
        <p className="mt-3">
          <Link href={`/reference/${of.table}#c-h`}>All {of.values.length} values</Link>
        </p>
      )}
    </section>
  );
}

export default async function Page() {
  const groups = await enums();
  const all = groups.flatMap((g) => g.enums);
  const text = intro(
    all.length,
    all.reduce((n, e) => n + e.values.length, 0),
  );
  const markdown = `${text}\n${groups
    .map(
      (g) =>
        `## ${g.label}\n\n${g.enums
          .map((e) => `### ${e.name}\n\n${e.values.map((v) => `- ${e.name}.${v.key} = ${v.id}`).join("\n")}`)
          .join("\n\n")}`,
    )
    .join("\n\n")}\n`;
  return (
    <div className="lay">
      <Trail
        of={[
          ["API reference", "/reference"],
          ["Enums", "/reference/enums"],
        ]}
      />
      <Sidebar kind="reference" active="enums" guides={await guides()} />
      <main className="main" id="main">
        <Doc
          crumb="API reference"
          html={await render(text)}
          markdown={markdown}
          toc={all.map((e) => ({ id: e.name, title: e.name, note: String(e.values.length) }))}
        >
          <div className="prose">
            {groups.map((g) => (
              <section key={g.label}>
                <h2>{g.label}</h2>
                {g.enums.map((e) => (
                  <Card key={e.name} of={e} />
                ))}
              </section>
            ))}
          </div>
        </Doc>
      </main>
    </div>
  );
}
