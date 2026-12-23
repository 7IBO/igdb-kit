// Writes functions.md, which ships with igdb-kit: every function in a line, by
// what it is for, then its enums. The guides show the main ones; an assistant
// reading node_modules, or a reader on GitHub, finds the others here.
// `bun scripts/functions-file.ts` writes it, a test holds it to the comments.
import { enums } from "../lib/enums";
import { topicEntries, topicModules } from "../lib/functions";
import { packageFile } from "../lib/guides";
import { TOPICS } from "../lib/topics";

export async function functionsFile() {
  const groups = await Promise.all(
    TOPICS.map(async (g) => {
      const topics = await Promise.all(
        g.topics.map(async (t) => {
          const { main, others } = await topicModules(t);
          const from =
            main && `${others ? "Mostly from" : "From"} \`${main}\`${others ? `, ${others}` : ""}.`;
          const lines = (await topicEntries(t)).map(
            (e) =>
              `- ${e.code ? `\`${e.title}\`` : e.title}${e.fields ? `, with \`${e.fields.join("()`, `")}()\`` : ""}: ${e.text}`,
          );
          return `### ${t.title}\n\n${[t.lead, from].filter(Boolean).join(" ")}\n\n${lines.join("\n")}`;
        }),
      );
      return `## ${g.label}\n\n${topics.join("\n\n")}`;
    }),
  );
  const named = (await enums()).map(
    (e) => `- \`${e.name}\`: \`${e.table}\`, as \`${e.name}.${e.picked.key}\``,
  );
  return `# Functions

Every function of igdb-kit in a line, by what it is for. The options, what a call gives and an example are in its comment, in \`dist/*.d.ts\`, which an editor shows on hover. The [guides](llms.txt) show the main ones at work.

${groups.join("\n\n")}

## Enums

The ids of IGDB's fixed values, by name, one enum for each table. From \`igdb-kit\`.

${named.join("\n")}
`;
}

if (import.meta.main) {
  const text = await functionsFile();
  if (text === (await packageFile("functions.md").catch(() => ""))) console.log("functions.md is up to date");
  else {
    await Bun.write(new URL("../../packages/igdb-kit/functions.md", import.meta.url), text);
    console.log("functions.md written");
  }
}
