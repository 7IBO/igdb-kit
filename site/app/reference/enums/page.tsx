import Link from "next/link";
import { Breaks } from "@/components/breaks";
import { Values } from "@/components/client/values";
import { Doc } from "@/components/doc";
import { Sidebar } from "@/components/sidebar";
import { Trail } from "@/components/trail";
import { type Enum, enums, LONG } from "@/lib/enums";
import { guides, render } from "@/lib/md";
import { ENUMS } from "@/lib/seo";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("/reference/enums", ENUMS.title, ENUMS.description);

/** What a long enum shows here, its most used values or its first ones: its table has the rest. */
const FIRST = 12;

const intro = (count: number, values: number, translated: number) => `# Enums

IGDB keeps its fixed values in tables, by id. igdb-kit exports ${count} of them as typed constants, ${values.toLocaleString("en-US")} values in all: write the name, the id goes out, with no request to look it up. Click a constant to copy it.

\`\`\`ts
import { GameType, Platform } from "igdb-kit";

await igdb.games
  .select("name")
  .where((g) => g.platforms.any(Platform.PlayStation5))
  .where((g) => g.game_type.eq(GameType.MainGame));
\`\`\`

${translated} of them also have names to show in an app, in nine languages: choose one at the top of a table. They are what [\`label("genres", Genre.Shooter, "fr")\`](/functions/languages#label) returns.

In the guides: [Filtering](/guides/queries#filtering) and [Reference values](/guides/conventions#reference-values).
`;

const fieldHref = (path: string) => `/reference/${path.split(".")[0]}#field-${path.split(".")[1]}`;

function Card({ of }: { of: Enum }) {
  const count = of.values.length;
  const shown = count <= LONG ? of.values : of.top.length ? of.top : of.values.slice(0, FIRST);
  const fields = of.used.slice(0, 3);
  return (
    <section aria-labelledby={of.name}>
      <h2 id={of.name} className="mono">
        <Breaks>{of.name}</Breaks>
      </h2>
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
        {shown.length < count &&
          ` Here, ${of.top.length ? `the ${shown.length} most used` : `the first ${shown.length}`} of ${count}.`}
      </p>
      <Values
        of={of.name}
        table={of.table}
        rows={shown}
        by={shown.length < count ? undefined : "id"}
        translated={of.translated}
      />
      {shown.length < count && (
        <p className="mt-3">
          <Link href={`/reference/${of.table}#c-h`}>All {count} values, from A to Z</Link>
        </p>
      )}
    </section>
  );
}

export default async function Page() {
  const all = await enums();
  const text = intro(
    all.length,
    all.reduce((n, e) => n + e.values.length, 0),
    all.filter((e) => e.translated).length,
  );
  const markdown = `${text}\n${all
    .map((e) => `## ${e.name}\n\n${e.values.map((v) => `- ${e.name}.${v.key} = ${v.id}`).join("\n")}`)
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
          toc={all.map((e) => ({ id: e.name, title: e.name }))}
        >
          <div className="prose">
            {all.map((e) => (
              <Card key={e.name} of={e} />
            ))}
          </div>
        </Doc>
      </main>
    </div>
  );
}
